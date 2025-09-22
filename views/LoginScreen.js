// LoginScreen.js — centered in the middle (no header), teal gradient, off-white card
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  TouchableWithoutFeedback,
  Keyboard,
  Platform,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import { auth } from "../firebaseConfig";
import { signInWithEmailAndPassword } from "firebase/auth";
import {
  useFonts,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";
import { getUserID, saveUserID } from "../services/common";

const ORANGE = "#D96A22";
const TEAL_BG_TOP = "#08393bff";
const TEAL_BG_BOTTOM = "#369397ff";
const PANEL = "#F2ECE2";
const TEAL_TEXT = "#0E4B4B";
const WHITE = "#FFFFFF";

export default function LoginScreen({ navigation }) {
  const [fontsLoaded] = useFonts({ Inter_500Medium, Inter_600SemiBold });
  const font500 = fontsLoaded ? { fontFamily: "Inter_500Medium" } : null;
  const font600 = fontsLoaded ? { fontFamily: "Inter_600SemiBold" } : null;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [initialUserID, setInitialUserID] = useState(null);

  const canSubmit = email.trim().length > 0 && password.length > 0;

  // ✅ load userID inside useEffect
  useEffect(() => {
    const fetchUserID = async () => {
      try {
        const userID = await getUserID();
        setInitialUserID(userID);
        console.log("Loaded userID:", userID);
      } catch (err) {
        console.log("Error fetching userID:", err);
      }
    };
    fetchUserID();
  }, []);

  const handleSubmit = async () => {
    if (!canSubmit) return;
    if (!email || !password) {
      Alert.alert("Please enter email and password");
      return;
    }

    try {
      const userCredentials = await signInWithEmailAndPassword(
        auth,
        email,
        password
      );
      const user = userCredentials.user;

      // save user id in local storage
      await saveUserID(user.uid);
      console.log("Signed in:", user.uid);

      // navigate to home
      navigation.reset({ index: 0, routes: [{ name: "Home" }] });
    } catch (error) {
      console.log("SignIn error", error);
      Alert.alert("SignIn error", error.message);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient
        colors={[TEAL_BG_TOP, TEAL_BG_BOTTOM]}
        style={styles.gradient}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.centerWrap}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
          >
            <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
              <View style={styles.stack}>
                {/* Hero text */}
                <View style={styles.hero}>
                  <Text style={[styles.heroTitle, font600]}>Hello Again!</Text>
                  <Text style={[styles.heroSub, font500]}>
                    Sign in to continue
                  </Text>
                </View>

                {/* Form card */}
                <View style={styles.card}>
                  {/* Email */}
                  <Text style={[styles.label, font600]}>Email</Text>
                  <View style={styles.inputRow}>
                    <MaterialIcons
                      name="alternate-email"
                      size={20}
                      color={TEAL_TEXT}
                    />
                    <TextInput
                      style={[styles.input, font500]}
                      placeholder="Enter your email"
                      placeholderTextColor="#0E4B4B99"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      textContentType="emailAddress"
                      returnKeyType="next"
                      value={email}
                      onChangeText={setEmail}
                    />
                  </View>

                  {/* Password */}
                  <Text style={[styles.label, font600]}>Password</Text>
                  <View style={styles.inputRow}>
                    <MaterialIcons
                      name="lock-outline"
                      size={20}
                      color={TEAL_TEXT}
                    />
                    <TextInput
                      style={[styles.input, font500]}
                      placeholder="Enter your password"
                      placeholderTextColor="#0E4B4B99"
                      secureTextEntry={!showPw}
                      autoCapitalize="none"
                      textContentType="password"
                      returnKeyType="go"
                      value={password}
                      onChangeText={setPassword}
                      onSubmitEditing={handleSubmit}
                    />
                    <Pressable
                      onPress={() => setShowPw((s) => !s)}
                      style={({ pressed }) => [
                        styles.eye,
                        pressed && { opacity: 0.7 },
                      ]}
                      android_ripple={{
                        color: "rgba(0,0,0,0.08)",
                        borderless: true,
                      }}
                    >
                      <MaterialIcons
                        name={showPw ? "visibility-off" : "visibility"}
                        size={20}
                        color={TEAL_TEXT}
                      />
                    </Pressable>
                  </View>

                  {/* Button */}
                  <Pressable
                    onPress={handleSubmit}
                    disabled={!canSubmit}
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      !canSubmit && styles.primaryBtnDisabled,
                      pressed && canSubmit && { transform: [{ scale: 0.99 }] },
                    ]}
                    android_ripple={{ color: "rgba(0,0,0,0.12)" }}
                  >
                    <Text style={[styles.primaryText, font600]}>Sign In</Text>
                  </Pressable>

                  {/* Forgot password */}
                  <Pressable
                    onPress={() => navigation?.navigate?.("Home")}
                    style={({ pressed }) => [
                      styles.linkWrap,
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    <Text style={[styles.linkText, font600]}>
                      Continue as guest?
                    </Text>
                  </Pressable>
                </View>

                {/* Footer */}
                <View style={styles.footerRow}>
                  <Text style={[styles.footerMuted, font500]}>
                    Don’t have an account?{" "}
                  </Text>
                  <Pressable onPress={() => navigation.navigate("Register")}>
                    <Text style={[styles.footerAction, font600]}>Sign Up</Text>
                  </Pressable>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </KeyboardAvoidingView>
        </ScrollView>
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: TEAL_BG_TOP },
  gradient: { flex: 1 },
  centerWrap: { flexGrow: 1, justifyContent: "center", paddingBottom: 24 },
  stack: { paddingHorizontal: 16 },
  hero: { alignItems: "center", marginBottom: 10 },
  heroTitle: {
    color: WHITE,
    fontSize: 26,
    lineHeight: 30,
    textAlign: "center",
  },
  heroSub: { color: WHITE, opacity: 0.9, marginTop: 2, textAlign: "center" },
  card: {
    backgroundColor: PANEL,
    borderRadius: 16,
    padding: 16,
    shadowColor: "#00000066",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  label: { color: TEAL_TEXT, marginTop: 8, marginBottom: 6, fontSize: 13 },
  inputRow: {
    backgroundColor: WHITE,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(14,75,75,0.18)",
    paddingHorizontal: 12,
    height: 46,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  input: { flex: 1, color: TEAL_TEXT, paddingLeft: 8, paddingRight: 8 },
  eye: { paddingHorizontal: 6, paddingVertical: 6 },
  primaryBtn: {
    backgroundColor: ORANGE,
    borderRadius: 12,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
  },
  primaryBtnDisabled: { opacity: 0.55 },
  primaryText: { color: WHITE, fontSize: 16 },
  linkWrap: { paddingVertical: 12, alignItems: "center" },
  linkText: { color: ORANGE, textDecorationLine: "underline" },
  footerRow: { flexDirection: "row", justifyContent: "center", marginTop: 18 },
  footerMuted: { color: WHITE, opacity: 0.9 },
  footerAction: { color: ORANGE, textDecorationLine: "underline" },
});
