// ResourceHubScreen.js — Section cards, larger type, SafeHaven chrome, a11y+ripples

import React, { useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Linking,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import {
  useFonts,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";

// Palette (matches app)
const BG_TOP = "#08393B";
const BG_BOTTOM = "#369397";
const PANEL = "#F2ECE2";
const SECTION_BG = "#E7E1D6"; // slightly darker than PANEL
const WHITE = "#FFFFFF";
const TEAL_TEXT = "#0E4B4B";
const ORANGE = "#D96A22";
const CALL_RED = "#D94343";

const contactData = [
  {
    title: "PDMA Khyber Pakhtunkhwa",
    subtitle: "Control Room",
    number: "091-9219636",
  },
  { title: "PDMA Punjab", subtitle: "Control Room", number: "042-99204408" },
  {
    title: "PDMA Balochistan",
    subtitle: "Control Room",
    number: "081-9241122",
  },
  { title: "PDMA Sindh", subtitle: "Control Room", number: "021-35381810" },
  {
    title: "GBDMA Gilgit Baltistan",
    subtitle: "Control Room",
    number: "05811-9208745",
  },
  { title: "NDMA (National)", subtitle: "Control Room", number: "051-9030729" },
  { title: "SDMA AJ&K", subtitle: "Control Room", number: "05822-921643" },
];

const ngoData = [
  {
    title: "Edhi Foundation",
    address: "Sarafa Bazaar, Bolton Market, Karachi",
    phone: "021-32413232",
  },
  {
    title: "Saylani Welfare Trust",
    address: "A-25 Bahadurabad Chowrangi, Karachi",
    phone: "021-111729526",
  },
  {
    title: "Akhuwat Foundation",
    address: "19-Civic Center, Township, Lahore",
    phone: "042-35122741",
  },
  {
    title: "Pakistan Red Crescent Society",
    address: "Sector H-8, Islamabad",
    phone: "051-4448311",
  },
  {
    title: "Alkhidmat Foundation",
    address: "Korangi Industrial Area, Karachi",
    phone: "021-35121376",
  },
  {
    title: "Hands Pakistan",
    address: "Gadap Town, Karachi",
    phone: "021-34159060",
  },
  {
    title: "Muslim Aid Pakistan",
    address: "Blue Area, Islamabad",
    phone: "051-4939281",
  },
  {
    title: "Islamic Relief Pakistan",
    address: "G-10/4, Islamabad",
    phone: "051-4440725",
  },
  {
    title: "Shelter Now Pakistan",
    address: "Peshawar Road, Islamabad",
    phone: "051-5481457",
  },
  {
    title: "Aga Khan Agency for Habitat",
    address: "Serena Business Complex, Islamabad",
    phone: "051-111253264",
  },
];

export default function ResourceHubScreen() {
  const navigation = useNavigation();
  const [fontsLoaded] = useFonts({ Inter_500Medium, Inter_600SemiBold });
  const font500 = useMemo(
    () => (fontsLoaded ? { fontFamily: "Inter_500Medium" } : null),
    [fontsLoaded]
  );
  const font600 = useMemo(
    () => (fontsLoaded ? { fontFamily: "Inter_600SemiBold" } : null),
    [fontsLoaded]
  );

  const callNumber = (num) =>
    Linking.openURL(`tel:${String(num).replace(/\s/g, "")}`);

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient colors={[BG_TOP, BG_BOTTOM]} style={styles.gradient}>
        <ScrollView
          stickyHeaderIndices={[0]}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Sticky header */}
          <View style={styles.headerWrapper}>
            <View style={styles.headerChrome}>
              <LinearGradient
                colors={["#E0712D", "#D45E1B"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.headerBar}
              >
                <Pressable
                  onPress={() => navigation.navigate("Home")}
                  style={({ pressed }) => [
                    styles.headerBack,
                    pressed && { opacity: 0.9 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Go back to Home"
                  android_ripple={{
                    color: "rgba(255,255,255,0.2)",
                    borderless: false,
                  }}
                  hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                >
                  <Ionicons name="arrow-back" size={22} color={WHITE} />
                </Pressable>

                <Text style={[styles.headerTitle, font600]} numberOfLines={1}>
                  Resource Hub
                </Text>
              </LinearGradient>
            </View>
          </View>

          {/* Page */}
          <View style={styles.pagePad}>
            {/* CONTACTS SECTION CARD */}
            <View
              style={styles.sectionCard}
              accessible
              accessibilityLabel="Contacts section with emergency phone numbers"
            >
              <Text style={[styles.sectionHeading, font600]}>Contacts</Text>

              <ScrollView
                nestedScrollEnabled
                style={styles.innerScroll}
                contentContainerStyle={styles.innerScrollContent}
                showsVerticalScrollIndicator={false}
              >
                {contactData.map((c, i) => (
                  <View
                    key={`c-${i}`}
                    style={styles.itemCard}
                    accessible
                    accessibilityLabel={`${c.title}, ${c.subtitle}, phone ${c.number}`}
                  >
                    <Text style={[styles.itemTitle, font600]} numberOfLines={2}>
                      {c.title}
                    </Text>
                    <Text style={[styles.itemSub, font500]}>{c.subtitle}</Text>

                    <View style={styles.row}>
                      <Text style={[styles.number, font600]} selectable>
                        {c.number}
                      </Text>
                      <Pressable
                        onPress={() => callNumber(c.number)}
                        style={({ pressed }) => [
                          styles.callBtn,
                          pressed && { opacity: 0.95 },
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={`Call ${c.title}`}
                        android_ripple={{
                          color: "rgba(255,255,255,0.25)",
                          borderless: false,
                        }}
                        hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                      >
                        <Ionicons name="call" size={18} color={WHITE} />
                        <Text style={[styles.callTxt, font600]}>Call Now</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </ScrollView>
            </View>

            {/* NGOS SECTION CARD */}
            <View
              style={styles.sectionCard}
              accessible
              accessibilityLabel="NGOs section with contact phone numbers"
            >
              <Text style={[styles.sectionHeading, font600]}>NGOs</Text>

              <ScrollView
                nestedScrollEnabled
                style={styles.innerScroll}
                contentContainerStyle={styles.innerScrollContent}
                showsVerticalScrollIndicator={false}
              >
                {ngoData.map((n, i) => (
                  <View
                    key={`n-${i}`}
                    style={styles.itemCard}
                    accessible
                    accessibilityLabel={`${n.title}, ${n.address}, phone ${n.phone}`}
                  >
                    <Text style={[styles.itemTitle, font600]} numberOfLines={2}>
                      {n.title}
                    </Text>
                    <Text style={[styles.itemSub, font500]}>{n.address}</Text>

                    <View style={styles.row}>
                      <Text style={[styles.number, font600]} selectable>
                        {n.phone}
                      </Text>
                      <Pressable
                        onPress={() => callNumber(n.phone)}
                        style={({ pressed }) => [
                          styles.callBtn,
                          pressed && { opacity: 0.95 },
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={`Call ${n.title}`}
                        android_ripple={{
                          color: "rgba(255,255,255,0.25)",
                          borderless: false,
                        }}
                        hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                      >
                        <Ionicons name="call" size={18} color={WHITE} />
                        <Text style={[styles.callTxt, font600]}>Call Now</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </ScrollView>
            </View>
          </View>
        </ScrollView>
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: BG_TOP },
  gradient: { flex: 1 },
  scrollContent: { paddingBottom: 24 },

  // Header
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
  headerTitle: { color: WHITE, fontSize: 22, lineHeight: 26, flexShrink: 1 },

  // Page
  pagePad: { paddingHorizontal: 16, paddingTop: 16 },

  // Section cards
  sectionCard: {
    backgroundColor: SECTION_BG,
    borderRadius: 18,
    padding: 12,
    marginBottom: 16,
    shadowColor: "#00000055",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 6,
  },
  sectionHeading: {
    color: TEAL_TEXT,
    fontSize: 18, // ↑ larger
    marginBottom: 8,
    paddingHorizontal: 4,
  },

  innerScroll: { maxHeight: 320 },
  innerScrollContent: { paddingBottom: 4 },

  // Item cards
  itemCard: {
    backgroundColor: PANEL,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    shadowColor: "#00000022",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 3,
  },
  itemTitle: { color: "#1B2B2B", fontSize: 17, marginBottom: 2 }, // ↑ larger
  itemSub: { color: "#4B5E5E", fontSize: 14, marginBottom: 10 }, // ↑ larger

  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  number: { color: TEAL_TEXT, fontSize: 15 }, // ↑ larger

  callBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: CALL_RED,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 24,
    shadowColor: "#00000033",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 4,
  },
  callTxt: { color: WHITE, fontSize: 14, marginLeft: 6 }, // ↑ larger
});
