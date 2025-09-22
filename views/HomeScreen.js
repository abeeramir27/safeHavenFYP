// HomeScreen.js — alerts from Firestore, user-location watch + user pin, +/– zoom,
// severity colors (mild→orange, moderate→yellow #FCD12A, severe/high→red), tap→AlertDetails

import React, {
  useEffect,
  useMemo,
  useState,
  useCallback,
  useRef,
} from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Platform,
  useWindowDimensions,
  Alert,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { CommonActions, useNavigation } from "@react-navigation/native";
import { MaterialIcons, FontAwesome5, Entypo } from "@expo/vector-icons";
import {
  useFonts,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";
import * as Location from "expo-location";
import MapView, { Marker, Circle, PROVIDER_GOOGLE } from "react-native-maps";

import ChatbotNav from "../components/ChatbotNav";
import chatbotIcon from "../assets/icons/chatbot.png";

// ⬇️ use your full alerts fetcher
import { getUserReportedAlerts } from "../services/userAlertService";
import { removeUserID, subscribeToAuthChanges } from "../services/authService";
import { signOut } from "firebase/auth";
import { auth } from "../firebaseConfig";
import { syncLocalTasksToFirestore } from "../services/tasksService";
import { syncLocalBadgesToFirestore } from "../services/badgesService";
import { getAddressFromCoords, getReliefWebAlerts } from "../services/common";

// mock counts

// PALETTE
const BG_TOP = "#08393B";
const BG_BOTTOM = "#369397";
const TILE_BG = "#0A4D50";
const PANEL = "#F2ECE2";
const PANEL_MUTED = "#E7E1D6";
const TEAL_TEXT = "#0E4B4B";
const ORANGE = "#D96A22";
const WHITE = "#FFFFFF";
const BADGE_RED = "#B93A2F";

// breathing room above bottom nav
const BOTTOM_NAV_RESERVE = 26;

// Fallback (Islamabad)
const FALLBACK_REGION = {
  latitude: 33.6844,
  longitude: 73.0479,
  latitudeDelta: 0.08,
  longitudeDelta: 0.08,
};

// severity → pin color (sync with details screen)
const pinColorFor = (sev) => {
  const s = String(sev || "").toLowerCase();
  if (s.includes("severe") || s.includes("critical")) return "#B93A2F"; // RED
  if (s.includes("moderate") || s.includes("medium")) return "#D96A22"; // ORANGE
  if (s.includes("mild") || s.includes("low")) return "#FCD12A"; // YELLOW
  return "#FCD12A"; // default
};

// normalize an alert for map + details (supports several field shapes)
const normalizeAlert = (raw, i) => {
  const d = raw || {};
  const locObj = (typeof d.location === "object" && d.location) || {};
  const latRaw = d.latitude ?? locObj.latitude ?? locObj.lat;
  const lngRaw = d.longitude ?? locObj.longitude ?? locObj.lng;

  const latitude = typeof latRaw === "string" ? parseFloat(latRaw) : latRaw;
  const longitude = typeof lngRaw === "string" ? parseFloat(lngRaw) : lngRaw;

  return {
    id: d.id ?? String(i),
    latitude,
    longitude,
    severity: d.severity ?? d.level ?? d.priority ?? "mild",
    disaster: d.disaster ?? d.title ?? d.type ?? "Alert Title",
    description: d.description ?? d.details ?? "No description available.",
    city:
      d.city ??
      d.locationName ??
      (typeof d.location === "string" ? d.location : undefined) ??
      "Unknown Region",
    createdAt: d.createdAt ?? d.timestamp ?? d.created_at,
    images: Array.isArray(d.images) ? d.images : d.image ? [d.image] : [],
    upvotes: d.upvotes ?? 0,
    downvotes: d.downvotes ?? 0,
    myVote: d.myVote ?? 0,
    __raw: d, // keep original too
  };
};

const HomeScreen = ({ navigation, userName = "there" }) => {
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  const [headerH, setHeaderH] = useState(0);
  const [user, setUser] = useState(null);

  const [userAlertCount, setUserAlertCount] = useState(0);
  const [alertCount, setAlertCount] = useState(0);

  const navigation1 = useNavigation();

  // check AsyncStorage on mount
  useEffect(() => {
    const unsubscribe = subscribeToAuthChanges((u) => {
      setUser(u);
    });
    return unsubscribe;
  }, [navigation]);

  useEffect(() => {
    if (user) {
      // console.log("user id", user.uid);
      syncLocalTasksToFirestore(user.uid);

      syncLocalBadgesToFirestore(user.uid);
    }
  }, [user, navigation]);

  const [fontsLoaded] = useFonts({ Inter_500Medium, Inter_600SemiBold });
  const font500 = fontsLoaded ? { fontFamily: "Inter_500Medium" } : null;
  const font600 = fontsLoaded ? { fontFamily: "Inter_600SemiBold" } : null;

  const onSignOut = async () => {
    try {
      // 1. Sign out from Firebase
      await signOut(auth);

      // 2. Clear locally stored user_id
      await removeUserID();

      // 3. Reset navigation to Login screen
      navigation.dispatch(
        CommonActions.reset({
          index: 0,
          routes: [{ name: "Login" }],
        })
      );

      console.log("User signed out successfully");
    } catch (error) {
      console.error("SignOut error:", error);
      Alert.alert("Error", "Failed to sign out. Please try again.");
    }
  };

  const openLogin = () => {
    navigation.dispatch(
      CommonActions.reset({ index: 0, routes: [{ name: "Login" }] })
    );
  };

  // map = 1/3 viewport; 3 tile rows in remainder
  const sizes = useMemo(() => {
    const verticalChrome =
      insets.top + insets.bottom + BOTTOM_NAV_RESERVE + headerH;
    const available = Math.max(0, winH - verticalChrome - 6);

    const MAP_CARD_MARGIN_V = 12 + 18;
    const MAP_CARD_PADDING_V = 18 + 18;
    const MAP_HEADER_ROW = 30;
    const MAP_OVERHEAD =
      MAP_CARD_MARGIN_V + MAP_CARD_PADDING_V + MAP_HEADER_ROW;

    const rawMap = Math.floor(available / 3);
    const mapBodyH = Math.max(120, Math.min(360, rawMap));

    const rowGap = 10;
    const tilesArea = Math.max(0, available - (mapBodyH + MAP_OVERHEAD));
    let tileH = Math.floor((tilesArea - 2 * rowGap) / 3);
    tileH = Math.max(84, Math.min(160, tileH));

    return { mapBodyH, tileH, rowGap };
  }, [winH, insets.top, insets.bottom, headerH]);

  // ---------- Map + location ----------
  const mapRef = useRef(null);
  const [initialRegion, setInitialRegion] = useState(FALLBACK_REGION);
  const [hasLocation, setHasLocation] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const firstLockRef = useRef(false);
  const lastRegionRef = useRef(FALLBACK_REGION); // for +/– zoom

  // we also render our own user marker to make sure it's visible
  const [userCoord, setUserCoord] = useState(null);
  const locationSubRef = useRef(null);

  const onRegionChangeComplete = (rgn) => {
    if (!rgn) return;
    lastRegionRef.current = {
      latitude: rgn.latitude,
      longitude: rgn.longitude,
      latitudeDelta: rgn.latitudeDelta,
      longitudeDelta: rgn.longitudeDelta,
    };
  };

  const startLocationWatch = useCallback(async () => {
    try {
      setRequesting(true);

      // Check services available (helps when GPS is off)
      const services = await Location.hasServicesEnabledAsync();
      if (!services) {
        setHasLocation(false);
        setInitialRegion(FALLBACK_REGION);
        return;
      }

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setHasLocation(false);
        setInitialRegion(FALLBACK_REGION);
        return;
      }

      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      if (pos?.coords) {
        const next = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        };
        setHasLocation(true);
        setUserCoord({
          latitude: next.latitude,
          longitude: next.longitude,
          accuracy: pos.coords.accuracy || 0,
        });
        setInitialRegion(next);
        lastRegionRef.current = next;
        mapRef.current?.animateToRegion(next, 500);
      }

      // Clear any previous subscription
      locationSubRef.current?.remove?.();

      // Live updates
      const sub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 4000,
          distanceInterval: 15,
        },
        (loc) => {
          if (!loc?.coords) return;
          const { latitude, longitude, accuracy } = loc.coords;
          setHasLocation(true);
          setUserCoord({ latitude, longitude, accuracy: accuracy || 0 });

          // auto-center on the very first fix only
          if (!firstLockRef.current) {
            firstLockRef.current = true;
            const next = {
              latitude,
              longitude,
              latitudeDelta: 0.05,
              longitudeDelta: 0.05,
            };
            lastRegionRef.current = next;
            mapRef.current?.animateToRegion(next, 600);
          }
        }
      );
      locationSubRef.current = sub;
    } catch {
      setHasLocation(false);
      setInitialRegion(FALLBACK_REGION);
    } finally {
      setRequesting(false);
    }
  }, []);

  useEffect(() => {
    startLocationWatch();
    return () => {
      // cleanup watcher on unmount
      try {
        locationSubRef.current?.remove?.();
      } catch {}
    };
  }, [startLocationWatch]);

  // ---------- Firestore alerts ----------
  const [alerts, setAlerts] = useState([]);

  const loadAlerts = useCallback(async () => {
    try {
      const raw = await getUserReportedAlerts(); // [{ id, ...doc.data(), myVote }]

      const formattedAlerts = await getReliefWebAlerts();

      setAlertCount(formattedAlerts.length);

      setUserAlertCount(raw.length);
      const cleaned = (raw || [])
        .map((r, i) => normalizeAlert(r, i))
        .filter(
          (p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude)
        );

      setAlerts(cleaned);
    } catch {
      setAlerts([]);
    }
  }, []);

  useEffect(() => {
    if (user) loadAlerts();
  }, [user, loadAlerts]);

  const recenter = async () => {
    try {
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      if (pos?.coords) {
        const next = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          latitudeDelta: lastRegionRef.current.latitudeDelta ?? 0.05,
          longitudeDelta: lastRegionRef.current.longitudeDelta ?? 0.05,
        };
        lastRegionRef.current = next;
        setUserCoord({
          latitude: next.latitude,
          longitude: next.longitude,
          accuracy: pos.coords.accuracy || 0,
        });
        mapRef.current?.animateToRegion(next, 500);
      }
    } catch {}
  };

  // +/- zoom helpers
  const zoomBy = (factor) => {
    const r = lastRegionRef.current || initialRegion;
    const next = {
      latitude: r.latitude,
      longitude: r.longitude,
      latitudeDelta: Math.min(
        80,
        Math.max(0.002, (r.latitudeDelta || 0.05) * factor)
      ),
      longitudeDelta: Math.min(
        80,
        Math.max(0.002, (r.longitudeDelta || 0.05) * factor)
      ),
    };
    lastRegionRef.current = next;
    mapRef.current?.animateToRegion(next, 200);
  };
  const zoomIn = () => zoomBy(0.6);
  const zoomOut = () => zoomBy(1.6);

  // ---------- UI ----------
  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient colors={[BG_TOP, BG_BOTTOM]} style={styles.gradient}>
        {/* HEADER */}
        <View
          style={styles.headerWrapper}
          onLayout={(e) => setHeaderH(e.nativeEvent.layout.height)}
        >
          <View style={styles.headerChrome}>
            <LinearGradient
              colors={["#E0712D", "#D45E1B"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.headerBar}
            >
              <Text style={[styles.headerText, font600]} numberOfLines={1}>
                Hi {userName},
              </Text>
              {user ? ( // 🔹 SIGN OUT BUTTON
                <Pressable
                  onPress={onSignOut}
                  style={({ pressed, focused }) => [
                    styles.headerAction,
                    pressed && { opacity: 0.9 },
                    focused && styles.headerActionFocused,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Sign out"
                  accessibilityHint="Double tap to sign out."
                  android_ripple={{
                    color: "rgba(255,255,255,0.18)",
                    borderless: false,
                  }}
                  hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                >
                  <FontAwesome5 name="sign-out-alt" size={22} color={WHITE} />
                  <Text style={[styles.headerActionText, font600]}>
                    Sign out
                  </Text>
                </Pressable>
              ) : (
                // 🔹 LOGIN BUTTON
                <Pressable
                  onPress={openLogin}
                  style={({ pressed, focused }) => [
                    styles.headerAction,
                    pressed && { opacity: 0.9 },
                    focused && styles.headerActionFocused,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Login"
                  accessibilityHint="Double tap to go to login screen."
                  android_ripple={{
                    color: "rgba(255,255,255,0.18)",
                    borderless: false,
                  }}
                  hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                >
                  <FontAwesome5 name="sign-in-alt" size={22} color={WHITE} />
                  <Text style={[styles.headerActionText, font600]}>
                    Sign In
                  </Text>
                </Pressable>
              )}
            </LinearGradient>
          </View>
        </View>

        {/* PAGE CONTENT (no scroll) */}
        <View style={styles.pagePad}>
          {/* Map card */}
          <View style={styles.mapCard}>
            <View style={styles.mapHeader}>
              <MaterialIcons name="place" size={22} color={TEAL_TEXT} />
              <Text style={[styles.mapText, font600]}>
                {hasLocation ? "Your Location Map" : "Map"}
              </Text>
            </View>

            {/* REAL MAP (absolute fill inside a clipping wrapper) */}
            <View style={[styles.mapBody, { height: sizes.mapBodyH }]}>
              <View style={styles.mapClip}>
                <MapView
                  provider={PROVIDER_GOOGLE}
                  ref={mapRef}
                  style={StyleSheet.absoluteFillObject}
                  initialRegion={initialRegion}
                  showsUserLocation
                  showsMyLocationButton={Platform.OS === "android"}
                  loadingEnabled
                  onRegionChangeComplete={onRegionChangeComplete}
                  accessibilityLabel="Map view showing your location with alert markers"
                >
                  {/* Our own user marker & small accuracy circle to ensure visibility */}
                  {userCoord && (
                    <>
                      <Circle
                        center={{
                          latitude: userCoord.latitude,
                          longitude: userCoord.longitude,
                        }}
                        radius={Math.min(userCoord.accuracy, 100)} // meters → adjust size
                        strokeColor="rgba(66, 133, 244, 0.8)" // outline
                        fillColor="rgba(66, 133, 244, 0.9)" // fill color
                        zIndex={3}
                      />
                      {userCoord.accuracy > 0 && (
                        <Circle
                          center={{
                            latitude: userCoord.latitude,
                            longitude: userCoord.longitude,
                          }}
                          radius={Math.min(userCoord.accuracy, 100)} // keep it small in this compact map
                          strokeColor="rgba(66,133,244,0.4)"
                          fillColor="rgba(66,133,244,0.15)"
                          zIndex={1}
                        />
                      )}
                    </>
                  )}

                  {/* Alert markers (severity colored) */}
                  {alerts.map((a) => (
                    <Marker
                      key={a.id}
                      identifier={`alert-${a.id}`}
                      coordinate={{
                        latitude: a.latitude,
                        longitude: a.longitude,
                      }}
                      title={a.disaster}
                      description={a.description}
                      pinColor={pinColorFor(a.severity)}
                      onPress={() =>
                        navigation.navigate("AlertDetails", {
                          alertId: a.id,
                          alert: {
                            disaster: a.disaster,
                            description: a.description,
                            city: a.city,
                            latitude: a.latitude,
                            longitude: a.longitude,
                            severity: a.severity,
                            createdAt: a.createdAt,
                            images: a.images,
                            upvotes: a.upvotes,
                            downvotes: a.downvotes,
                            myVote: a.myVote,
                            ...a.__raw,
                          },
                        })
                      }
                      zIndex={2}
                    />
                  ))}
                </MapView>
              </View>

              {/* Recenter & Zoom controls */}
              <Pressable
                onPress={recenter}
                style={({ pressed }) => [
                  styles.fab,
                  pressed && { opacity: 0.92 },
                ]}
                accessibilityRole="button"
                accessibilityLabel={
                  requesting ? "Locating…" : "Recenter to my location"
                }
                android_ripple={{ color: "rgba(0,0,0,0.12)", borderless: true }}
              >
                <MaterialIcons
                  name={requesting ? "gps-fixed" : "my-location"}
                  size={20}
                  color={WHITE}
                />
                <Text style={[styles.fabText, font600]}>
                  {requesting ? "Locating…" : "Recenter"}
                </Text>
              </Pressable>

              <View style={styles.zoomStack}>
                <Pressable
                  onPress={zoomIn}
                  style={({ pressed }) => [
                    styles.zoomBtn,
                    pressed && { opacity: 0.92 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Zoom in"
                  android_ripple={{
                    color: "rgba(0,0,0,0.12)",
                    borderless: true,
                  }}
                >
                  <Text style={styles.zoomText}>＋</Text>
                </Pressable>
                <Pressable
                  onPress={zoomOut}
                  style={({ pressed }) => [
                    styles.zoomBtn,
                    pressed && { opacity: 0.92 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Zoom out"
                  android_ripple={{
                    color: "rgba(0,0,0,0.12)",
                    borderless: true,
                  }}
                >
                  <Text style={styles.zoomText}>－</Text>
                </Pressable>
              </View>
            </View>
          </View>

          {/* Tiles grid */}
          <View style={[styles.grid, { rowGap: sizes.rowGap }]}>
            <Tile
              icon={
                <FontAwesome5 name="clipboard-check" size={28} color={ORANGE} />
              }
              label="Test Your Preparedness"
              onPress={() => navigation.navigate("Tasks")}
              fontStyle={font600}
              height={sizes.tileH}
            />
            <Tile
              icon={<MaterialIcons name="bar-chart" size={30} color={ORANGE} />}
              label="Performance"
              onPress={() => {
                if (user) {
                  navigation.navigate("Performance");
                } else {
                  Alert.alert(
                    "Sign in Required",
                    "You need to sign in first to open this module.",
                    [{ text: "OK" }]
                  );
                }
              }}
              fontStyle={font600}
              height={sizes.tileH}
            />
            <Tile
              icon={
                <MaterialIcons
                  name="notifications-active"
                  size={30}
                  color={ORANGE}
                />
              }
              label="Alerts"
              badge={alertCount}
              onPress={() => navigation.navigate("Alerts")}
              fontStyle={font600}
              height={sizes.tileH}
            />
            <Tile
              icon={<Entypo name="megaphone" size={30} color={ORANGE} />}
              label="User Reported Alerts"
              badge={userAlertCount}
              onPress={() => {
                if (user) {
                  navigation.navigate("UserReportedAlerts");
                } else {
                  Alert.alert(
                    "Sign in Required",
                    "You need to sign in first to open this module.",
                    [{ text: "OK" }]
                  );
                }
              }}
              fontStyle={font600}
              height={sizes.tileH}
            />
            <Tile
              icon={
                <FontAwesome5 name="book-medical" size={26} color={ORANGE} />
              }
              label="Safety Guidelines"
              onPress={() => navigation.navigate("SafetyGuidelines")}
              fontStyle={font600}
              height={sizes.tileH}
            />
            <Tile
              icon={
                <MaterialIcons name="library-books" size={28} color={ORANGE} />
              }
              label="Resource Hub"
              onPress={() => navigation.navigate("ResourceHub")}
              fontStyle={font600}
              height={sizes.tileH}
            />
          </View>

          <View style={{ height: BOTTOM_NAV_RESERVE }} />
        </View>
      </LinearGradient>

      <ChatbotNav
        navigation={navigation}
        badgeCount={null}
        accessibilityLabel="Open SafeHaven chatbot"
        iconSource={chatbotIcon}
        bottomOffset={100}
        rightOffset={20}
        greetOnMount
      />
    </SafeAreaView>
  );
};

const Tile = ({ icon, label, badge, onPress, fontStyle, height }) => (
  <Pressable
    onPress={onPress}
    style={({ pressed, focused }) => [
      styles.card,
      { height },
      pressed && styles.cardPressed,
      focused && styles.cardFocused,
    ]}
    accessibilityRole="button"
    accessibilityLabel={badge !== undefined ? `${label}. ${badge} new.` : label}
    accessibilityHint="Opens this section."
    focusable
    android_ripple={{ color: "rgba(0,0,0,0.15)", borderless: false }}
    hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
  >
    <View style={styles.icon}>{icon}</View>
    <Text style={[styles.cardText, fontStyle]}>{label}</Text>
    {badge !== undefined && (
      <View style={styles.badge}>
        <Text style={[styles.badgeText, fontStyle]}>{badge}</Text>
      </View>
    )}
  </Pressable>
);

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: BG_TOP },
  gradient: { flex: 1 },

  headerWrapper: {
    backgroundColor: "transparent",
    zIndex: 10,
    ...Platform.select({
      android: { elevation: 10 },
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.15,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
      },
    }),
  },
  headerChrome: {
    width: "100%",
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    overflow: "hidden",
  },
  headerBar: {
    width: "100%",
    paddingVertical: 14,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerText: { color: WHITE, fontSize: 22, lineHeight: 26 },
  headerAction: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.18)",
  },
  headerActionFocused: {
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.75)",
  },
  headerActionText: {
    color: WHITE,
    fontSize: 16,
    marginLeft: 10,
    lineHeight: 20,
  },

  pagePad: { flex: 1, paddingHorizontal: 16 },

  mapCard: {
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
    backgroundColor: PANEL,
    borderRadius: 20,
    paddingVertical: 18,
    paddingHorizontal: 18,
    marginTop: 12,
    marginBottom: 18,
    shadowColor: "#00000088",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 6,
  },
  mapHeader: { flexDirection: "row", alignItems: "center", marginBottom: 10 },
  mapText: { marginLeft: 6, fontSize: 16, color: TEAL_TEXT },

  mapBody: {
    backgroundColor: PANEL_MUTED,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  mapClip: {
    position: "relative",
    width: "100%",
    height: "100%",
    borderRadius: 12,
    overflow: "hidden",
  },

  // Recenter button
  fab: {
    position: "absolute",
    right: 10,
    top: 10,
    backgroundColor: ORANGE,
    borderRadius: 18,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    ...Platform.select({
      android: { elevation: 4 },
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.25,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 3 },
      },
    }),
  },
  fabText: { color: WHITE, fontSize: 12 },

  // Zoom stack (+ / –)
  zoomStack: {
    position: "absolute",
    right: 10,
    bottom: 10,
    flexDirection: "column",
    gap: 8,
  },
  zoomBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: ORANGE,
    alignItems: "center",
    justifyContent: "center",
    ...Platform.select({
      android: { elevation: 3 },
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.2,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 2 },
      },
    }),
  },
  zoomText: { color: WHITE, fontSize: 20, lineHeight: 20 },

  grid: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: "3%",
    justifyContent: "space-between",
  },

  card: {
    position: "relative",
    width: "48%",
    backgroundColor: TILE_BG,
    borderRadius: 18,
    marginBottom: 8,
    paddingHorizontal: 8,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 9,
  },
  cardPressed: { opacity: 0.92 },
  cardFocused: { borderColor: WHITE, borderWidth: 2 },
  icon: { marginBottom: 10 },
  cardText: { fontSize: 16, lineHeight: 20, color: WHITE, textAlign: "center" },

  badge: {
    position: "absolute",
    top: 10,
    right: 10,
    backgroundColor: BADGE_RED,
    borderRadius: 12,
    paddingHorizontal: 7,
    paddingVertical: 3,
    minWidth: 22,
    alignItems: "center",
  },
  badgeText: { color: WHITE, fontSize: 12 },
});

export default HomeScreen;
