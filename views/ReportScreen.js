// ReportScreen.js — 350-char description, larger image & description boxes,
// multiline wraps + Enter closes keyboard, tight bottom padding, validate-on-press.

import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  Platform,
  Dimensions,
  Image,
  TextInput,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Keyboard,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Picker } from "@react-native-picker/picker";
import { LinearGradient } from "expo-linear-gradient";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import * as Location from "expo-location";
import MapView, { Marker } from "react-native-maps";
import { useNavigation } from "@react-navigation/native";

import { collection, addDoc, serverTimestamp } from "firebase/firestore";
import * as ImagePicker from "expo-image-picker";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { v4 as uuidv4 } from "uuid";
import { db } from "../firebaseConfig";

import {
  useFonts,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";
import { subscribeToAuthChanges } from "../services/authService";

// Brand palette
const BG_TOP = "#08393B";
const BG_BOTTOM = "#369397";
const PANEL = "#F2ECE2";
const WHITE = "#FFFFFF";
const TEAL_TEXT = "#0E4B4B";
const ORANGE = "#D96A22";

const screenH = Dimensions.get("window").height;
const DESC_MAX = 350; // ⬅️ increased

export default function ReportScreen() {
  const navigation = useNavigation();

  // form state
  const [disaster, setDisaster] = useState("Flood");
  const [severity, setSeverity] = useState("Moderate");

  // location
  const [locationLabel, setLocationLabel] = useState(null);
  const [coords, setCoords] = useState(null);
  const [loadingLocation, setLoadingLocation] = useState(true);
  const [manualLocation, setManualLocation] = useState(null);

  // image + description
  const [image, setImage] = useState(null);
  const [pickerNote, setPickerNote] = useState("");
  const [description, setDescription] = useState("");
  const [uploading, setUploading] = useState(false);

  // user id
  const [uid, setUid] = useState("");

  // validation helper flags
  const [touchedDesc, setTouchedDesc] = useState(false);
  const [touchedDisaster, setTouchedDisaster] = useState(false);
  const [touchedSeverity, setTouchedSeverity] = useState(false);

  const [submitted, setSubmitted] = useState(false);

  const [fontsLoaded] = useFonts({ Inter_500Medium, Inter_600SemiBold });
  const font500 = fontsLoaded ? { fontFamily: "Inter_500Medium" } : null;
  const font600 = fontsLoaded ? { fontFamily: "Inter_600SemiBold" } : null;

  // get current location
  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          setLocationLabel("Permission Denied");
          setLoadingLocation(false);

          // redirect if user denies permission
          navigation.navigate("UserReportedAlerts");
          return;
        }

        const { coords: c } = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Lowest,
          timeout: 5000,
        }).catch(() => {
          // redirect if location (GPS) is off
          setLocationLabel("Location Off");
          navigation.navigate("UserReportedAlerts");
          throw new Error("Location services off");
        });

        if (c) {
          setCoords({ latitude: c.latitude, longitude: c.longitude });

          const reverse = await Location.reverseGeocodeAsync(c);
          const city =
            reverse?.[0]?.city ||
            reverse?.[0]?.subregion ||
            reverse?.[0]?.region ||
            "Unknown";
          setLocationLabel(reverse[0].formattedAddress);

          // console.log(reverse);

          // get user id for local storage
          getUserID();
        }
      } catch {
        setLocationLabel("Unable to determine");
        navigation.navigate("UserReportedAlerts"); // also redirect if any other error occurs
      } finally {
        setLoadingLocation(false);
      }
    })();
  }, [navigation]);

  const getUserID = async () => {
    try {
      const unsubscribe = subscribeToAuthChanges((u) => {
        setUid(u.uid);
      });
      return unsubscribe;
      // const id = await AsyncStorage.getItem("user_id");
      // setUid(id || "anonymous");
      // return id || "anonymous";
    } catch {
      return "anonymous";
    }
  };

  // Image attach (placeholder only; no picker dependency)
  const pickImage = async (fromCamera = false) => {
    const permission = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert("Permission denied");
      return;
    }

    const result = fromCamera
      ? await ImagePicker.launchCameraAsync({ quality: 1, base64: true })
      : await ImagePicker.launchImageLibraryAsync({ quality: 1, base64: true });

    if (!result.canceled) {
      const base64 = result.assets[0].base64;
      setImage(`data:image/jpeg;base64,${base64}`);
    }
  };

  // validation
  const descValid =
    description.trim().length > 0 && description.length <= DESC_MAX;
  const disasterValid = !!disaster;
  const severityValid = !!severity;
  const imageValid = !!image;
  const formValid = disasterValid && severityValid && descValid;

  const showDescError = touchedDesc && !descValid;
  const showDisasterError = touchedDisaster && !disasterValid;
  const showSeverityError = touchedSeverity && !severityValid;

  // Smooth auto-scroll to first invalid section
  const scrollRef = useRef(null);
  const yDisaster = useRef(0);
  const ySeverity = useRef(0);
  const yDesc = useRef(0);

  const scrollToY = (y) =>
    scrollRef.current?.scrollTo({ y: Math.max(y - 12, 0), animated: true });

  const handleReport = async () => {
    Keyboard.dismiss();

    if (!formValid) {
      setTouchedDesc(true);
      setTouchedDisaster(true);
      setTouchedSeverity(true);

      if (!disasterValid) scrollToY(yDisaster.current);
      else if (!severityValid) scrollToY(ySeverity.current);
      else if (!descValid) scrollToY(yDesc.current);

      Alert.alert(
        "Missing info",
        `Please fill Disaster, Severity and Description (max ${DESC_MAX} chars).`
      );
      return;
    }

    if (submitted) return;
    setSubmitted(true);

    const loc = manualLocation || coords;
    // const userId = await getUserID();

    setUploading(true);
    try {
      const payload = {
        createdAt: serverTimestamp(),
        user_id: uid,
        disaster,
        severity,
        description: description.trim().slice(0, DESC_MAX),
        image: image || null,
        city: locationLabel || "Unknown",
        latitude: loc?.latitude ?? null,
        longitude: loc?.longitude ?? null,
        upvotes: 0,
        downvotes: 0,
      };

      await addDoc(collection(db, "alert"), payload);
    } catch (error) {
      console.error("Error saving alert:", error);
    } finally {
      setUploading(false);
    }

    // setTimeout(() => navigation.replace("UserReportedAlerts"), 800);
    setTimeout(() => navigation.goBack(), 800);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient colors={[BG_TOP, BG_BOTTOM]} style={styles.gradient}>
        {/* Header */}
        <View style={styles.headerWrapper}>
          <View style={styles.headerChrome}>
            <LinearGradient
              colors={["#E0712D", "#D45E1B"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.headerBar}
            >
              <Pressable
                onPress={() => navigation.goBack()}
                style={({ pressed }) => [
                  styles.headerBack,
                  pressed && { opacity: 0.9 },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                android_ripple={{
                  color: "rgba(255,255,255,0.2)",
                  borderless: false,
                }}
                hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
              >
                <Ionicons name="arrow-back" size={22} color={WHITE} />
              </Pressable>

              <Text style={[styles.headerTitle, font600]} numberOfLines={1}>
                Report Alert
              </Text>
            </LinearGradient>
          </View>
        </View>

        {/* Content */}
        {submitted ? (
          <View
            style={styles.successWrap}
            accessible
            accessibilityLabel="Alert reported successfully"
          >
            <Ionicons name="checkmark-circle" size={80} color={WHITE} />
            <Text style={[styles.successText, font600]}>Alert Reported!</Text>
          </View>
        ) : (
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
          >
            <ScrollView
              ref={scrollRef}
              contentContainerStyle={{ paddingBottom: 24 }} // tight bottom
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.pagePad}>
                {/* Disaster (required) */}
                <View
                  style={styles.card}
                  onLayout={(e) => (yDisaster.current = e.nativeEvent.layout.y)}
                >
                  <View style={styles.labelRow}>
                    <Text style={[styles.label, font600]}>
                      Disaster to Report <Text style={styles.reqStar}>*</Text>
                    </Text>
                    <Text style={styles.reqChip}>Required</Text>
                  </View>
                  <View
                    style={[
                      styles.pickerBox,
                      showDisasterError && styles.errorBorder,
                    ]}
                  >
                    <Picker
                      mode="dropdown"
                      selectedValue={disaster}
                      onValueChange={(v) => {
                        setDisaster(v);
                        setTouchedDisaster(true);
                      }}
                      style={styles.picker}
                      dropdownIconColor={TEAL_TEXT}
                      accessibilityLabel="Choose disaster type"
                    >
                      <Picker.Item label="Flood" value="Flood" />
                      <Picker.Item label="Hailstorm" value="Hailstorm" />
                      <Picker.Item label="Thunderstorm" value="Thunderstorm" />
                      <Picker.Item label="Cyclone" value="Cyclone" />
                      <Picker.Item label="Fog/Smog" value="Fog/Smog" />
                      <Picker.Item label="Heatwave" value="Heatwave" />
                      <Picker.Item label="Drought" value="Drought" />
                    </Picker>
                  </View>
                  {showDisasterError && (
                    <Text style={styles.errorText}>Disaster is required.</Text>
                  )}
                </View>

                {/* Severity (required) */}
                <View
                  style={styles.card}
                  onLayout={(e) => (ySeverity.current = e.nativeEvent.layout.y)}
                >
                  <View style={styles.labelRow}>
                    <Text style={[styles.label, font600]}>
                      Severity <Text style={styles.reqStar}>*</Text>
                    </Text>
                    <Text style={styles.reqChip}>Required</Text>
                  </View>
                  <View
                    style={[
                      styles.pickerBox,
                      showSeverityError && styles.errorBorder,
                    ]}
                  >
                    <Picker
                      mode="dropdown"
                      selectedValue={severity}
                      onValueChange={(v) => {
                        setSeverity(v);
                        setTouchedSeverity(true);
                      }}
                      style={styles.picker}
                      dropdownIconColor={TEAL_TEXT}
                      accessibilityLabel="Choose severity"
                    >
                      <Picker.Item label="Mild" value="Mild" />
                      <Picker.Item label="Moderate" value="Moderate" />
                      <Picker.Item label="Severe" value="Severe" />
                      <Picker.Item label="Critical" value="Critical" />
                    </Picker>
                  </View>
                  {showSeverityError && (
                    <Text style={styles.errorText}>Severity is required.</Text>
                  )}
                </View>

                {/* Image (single | optional) */}
                <View style={styles.card} accessibilityLabel="Attach image">
                  <Text style={[styles.label, font600]}>Image (optional)</Text>

                  {image ? (
                    <View style={styles.imageRow}>
                      <Image
                        source={{ uri: `data:image/jpeg;base64,${image}` }}
                        style={styles.preview}
                      />
                      <Pressable
                        onPress={() => {
                          setImage(null);
                          setPickerNote("");
                        }}
                        style={({ pressed }) => [
                          styles.smallBtn,
                          pressed && { opacity: 0.9 },
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel="Remove attached image"
                        android_ripple={{
                          color: "rgba(0,0,0,0.08)",
                          borderless: false,
                        }}
                        hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                      >
                        <MaterialIcons name="delete" size={18} color={WHITE} />
                        <Text style={[styles.smallBtnText, font600]}>
                          Remove
                        </Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable
                      onPress={pickImage}
                      style={({ pressed }) => [
                        styles.attachBtn,
                        pressed && { opacity: 0.95 },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel="Attach an image"
                      android_ripple={{
                        color: "rgba(0,0,0,0.08)",
                        borderless: false,
                      }}
                      hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                    >
                      <Ionicons name="image" size={18} color={WHITE} />
                      <Text style={[styles.attachTxt, font600]}>
                        Attach Image
                      </Text>
                    </Pressable>
                  )}

                  <Text style={[styles.helpText, font500]}>
                    {pickerNote || "Only one image can be attached."}
                  </Text>
                </View>

                {/* Description (required, MULTILINE wraps + Enter closes) */}
                <View
                  style={styles.card}
                  onLayout={(e) => (yDesc.current = e.nativeEvent.layout.y)}
                >
                  <View style={styles.labelRow}>
                    <Text style={[styles.label, font600]}>
                      Description <Text style={styles.reqStar}>*</Text>
                    </Text>
                    <Text style={styles.reqChip}>Required</Text>
                  </View>
                  <View
                    style={[
                      styles.descBox,
                      showDescError && styles.errorBorder,
                    ]}
                  >
                    <TextInput
                      style={[styles.descInput, font500]}
                      placeholder={`Describe the situation (max ${DESC_MAX} characters)`}
                      placeholderTextColor="#7aa1a1"
                      value={description}
                      onChangeText={(t) => setDescription(t.slice(0, DESC_MAX))}
                      onBlur={() => setTouchedDesc(true)}
                      multiline
                      numberOfLines={5}
                      textAlignVertical="top"
                      maxLength={DESC_MAX}
                      // Close keyboard when Enter/Done is pressed (without inserting newline)
                      onKeyPress={({ nativeEvent }) => {
                        if (nativeEvent.key === "Enter") {
                          Keyboard.dismiss();
                        }
                      }}
                      returnKeyType="done"
                      accessibilityLabel="Description"
                    />
                  </View>
                  <View style={styles.descFooter}>
                    {showDescError ? (
                      <Text style={[styles.errorText, { marginTop: 0 }]}>
                        Description is required (max {DESC_MAX} chars).
                      </Text>
                    ) : (
                      <View />
                    )}
                    <Text style={[styles.counter, font600]}>
                      {description.length}/{DESC_MAX}
                    </Text>
                  </View>
                </View>

                {/* Location */}
                <View
                  style={styles.card}
                  accessibilityRole="summary"
                  accessibilityLabel="Location"
                >
                  <Text style={[styles.label, font600]}>Location</Text>

                  {loadingLocation ? (
                    <ActivityIndicator
                      size="small"
                      color={TEAL_TEXT}
                      accessibilityLabel="Loading your location"
                    />
                  ) : locationLabel === "Unable to determine" ? (
                    <>
                      <Text style={[styles.locationText, font500]}>
                        Long-press on the map to drop a pin.
                      </Text>
                      <View style={styles.mapWrap}>
                        <MapView
                          style={styles.map}
                          initialRegion={{
                            latitude: 30.3753,
                            longitude: 69.3451,
                            latitudeDelta: 8,
                            longitudeDelta: 8,
                          }}
                          onLongPress={(e) => {
                            const { latitude, longitude } =
                              e.nativeEvent.coordinate;
                            setManualLocation({ latitude, longitude });
                          }}
                          accessibilityLabel="Map to choose a location"
                        >
                          {manualLocation && (
                            <Marker
                              coordinate={manualLocation}
                              title="Selected Location"
                            />
                          )}
                        </MapView>
                      </View>
                    </>
                  ) : (
                    <>
                      <Text style={[styles.locationText, font600]}>
                        {locationLabel}
                      </Text>
                      {!!(manualLocation || coords) && (
                        <Text style={[styles.coords, font500]}>
                          {(manualLocation || coords).latitude.toFixed(4)},{" "}
                          {(manualLocation || coords).longitude.toFixed(4)}
                        </Text>
                      )}
                    </>
                  )}

                  {locationLabel === "Permission Denied" && (
                    <Text style={[styles.permissionNote, font500]}>
                      Location permission was denied. You can enable it in
                      settings or use the map when available.
                    </Text>
                  )}
                </View>

                {/* Report CTA — always clickable; validates on press */}
                <Pressable
                  onPress={handleReport}
                  style={({ pressed }) => [
                    styles.reportBtn,
                    pressed && { opacity: 0.92 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Submit disaster report"
                  android_ripple={{
                    color: "rgba(255,255,255,0.25)",
                    borderless: false,
                  }}
                  hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
                >
                  <Text style={[styles.reportTxt, font600]}>Report</Text>
                </Pressable>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        )}
      </LinearGradient>
    </SafeAreaView>
  );
}

// Styles
const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: BG_TOP },
  gradient: { flex: 1 },

  // Sticky header
  headerWrapper: {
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
    overflow: "hidden",
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
  },
  headerBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  headerBack: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
    marginRight: 10,
  },
  headerTitle: {
    color: WHITE,
    fontSize: 22,
    lineHeight: 26,
    textAlign: "left",
    flexShrink: 1,
  },

  // Content
  pagePad: { paddingHorizontal: 16, paddingTop: 16 },

  card: {
    backgroundColor: PANEL,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: "#00000066",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },

  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  label: { color: TEAL_TEXT, fontSize: 14 },
  reqStar: { color: "#C14E16" },
  reqChip: {
    backgroundColor: "rgba(193, 78, 22, 0.12)",
    color: "#C14E16",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    fontSize: 11,
  },

  pickerBox: {
    backgroundColor: WHITE,
    borderRadius: 12,
    height: 56,
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  picker: Platform.select({
    android: { height: 56, color: TEAL_TEXT, transform: [{ translateY: 2 }] },
    ios: { height: 44, color: TEAL_TEXT },
  }),

  // Image attach (larger)
  attachBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: ORANGE,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  attachTxt: { color: WHITE, fontSize: 14, marginLeft: 8 },
  imageRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 8,
  },
  preview: {
    width: 160, // ⬆ bigger
    height: 120, // ⬆ bigger
    borderRadius: 12,
    backgroundColor: WHITE,
  },
  smallBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#C14E16",
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  smallBtnText: { color: WHITE, fontSize: 13, marginLeft: 6 },
  helpText: { color: "#6B7B7B", fontSize: 12, marginTop: 8 },

  // Description (larger area, wraps; Enter dismisses)
  descBox: {
    backgroundColor: WHITE,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  descInput: {
    minHeight: 120, // ⬆ taller
    color: TEAL_TEXT,
    fontSize: 14,
    textAlignVertical: "top",
  },
  descFooter: {
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  counter: { color: "#6B7B7B", fontSize: 12 },

  // Location
  locationText: { color: TEAL_TEXT, fontSize: 15, marginTop: 4 },
  coords: { color: "#5B6E6E", fontSize: 12, marginTop: 2 },
  permissionNote: { color: "#6B7B7B", fontSize: 12, marginTop: 8 },
  mapWrap: {
    borderRadius: 12,
    overflow: "hidden",
    marginTop: 10,
    backgroundColor: WHITE,
  },
  map: { height: Math.max(200, screenH * 0.28), width: "100%" },

  // Errors
  errorBorder: {
    borderWidth: 1,
    borderColor: "#C14E16",
  },
  errorText: { color: "#C14E16", fontSize: 12, marginTop: 6 },

  // CTA
  reportBtn: {
    backgroundColor: ORANGE,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 20,
    marginTop: 4,
    shadowColor: "#00000055",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 7,
  },
  reportTxt: { color: WHITE, fontSize: 16 },

  // Success
  successWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  successText: { color: WHITE, fontSize: 20, marginTop: 10 },
});
