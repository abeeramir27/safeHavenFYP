import React, { useState, useMemo } from "react";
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
import { LinearGradient } from "expo-linear-gradient";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { auth } from "../firebaseConfig";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { MaterialIcons } from "@expo/vector-icons";
import {
  useFonts,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";

// My palette
const ORANGE = "#D96A22";
const TEAL_BG_TOP = "#08393bff";
const TEAL_BG_BOTTOM = "#369397ff";
const PANEL = "#F2ECE2";
const TEAL_TEXT = "#0E4B4B";
const WHITE = "#FFFFFF";
const ERROR = "#B93A2F";

export default function RegisterScreen({ navigation, onRegister }) {
  const [fontsLoaded] = useFonts({ Inter_500Medium, Inter_600SemiBold });
  const font500 = fontsLoaded ? { fontFamily: "Inter_500Medium" } : null;
  const font600 = fontsLoaded ? { fontFamily: "Inter_600SemiBold" } : null;

  // Form state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [showPw2, setShowPw2] = useState(false);

  // phone numeric and length-capped to 12
  const onChangeContact = (txt) => {
    const digits = txt.replace(/[^\d]/g, "").slice(0, 12);
    setContact(digits);
  };

  // minimal validation
  const contactValid = useMemo(() => /^03\d{8,13}$/.test(contact), [contact]);
  const pwMatch = password.length > 0 && password === confirm;
  const canSubmit =
    email.trim().length > 0 &&
    name.trim().length > 0 &&
    password.length > 0 &&
    confirm.length > 0 &&
    pwMatch &&
    contactValid;

  const saveUserID = async (userID) => {
    await AsyncStorage.setItem("user_id", userID);
  };

  const handleSubmit = async () => {
    if (!canSubmit) return;
    if (!email || !password) {
      Alert.alert("Error", "Please fill in email, password and name");
      return;
    }

    if (password.length < 6) {
      Alert.alert("Error", "Password should be atleast 6 characters long");
      return;
    }

    try {
      const userCredentials = await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );
      const user = userCredentials.user;
      // update user profile
      // await updateProfile(user, {name: name, contact: contactNumber})
      // await user.reload()
      Alert.alert("Account successfully created");
      // navigate to HomeScreen

      // save user id in local storage
      saveUserID(user.uid);
      navigation.reset({ index: 0, routes: [{ name: "Home" }] });
    } catch (error) {
      console.log("SignUp Error", error);
      Alert.alert("SignUp Error", error.message);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient
        colors={[TEAL_BG_TOP, TEAL_BG_BOTTOM]}
        style={styles.gradient}
      >
        <ScrollView
          contentContainerStyle={styles.centerWrap}
          keyboardShouldPersistTaps="handled"
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
          >
            <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
              <View style={styles.stack}>
                {/* Centered hero (matches login style) */}
                <View style={styles.hero}>
                  <Text style={[styles.heroTitle, font600]}>
                    Nice to see you!
                  </Text>
                  <Text style={[styles.heroSub, font500]}>
                    Create your account
                  </Text>
                </View>

                {/* Off-white form card */}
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
                      textContentType="newPassword"
                      returnKeyType="next"
                      value={password}
                      onChangeText={setPassword}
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

                  {/* Confirm Password */}
                  <Text style={[styles.label, font600]}>Confirm Password</Text>
                  <View style={styles.inputRow}>
                    <MaterialIcons
                      name="lock-outline"
                      size={20}
                      color={TEAL_TEXT}
                    />
                    <TextInput
                      style={[styles.input, font500]}
                      placeholder="Enter your password again"
                      placeholderTextColor="#0E4B4B99"
                      secureTextEntry={!showPw2}
                      autoCapitalize="none"
                      textContentType="password"
                      returnKeyType="next"
                      value={confirm}
                      onChangeText={setConfirm}
                    />
                    <Pressable
                      onPress={() => setShowPw2((s) => !s)}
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
                        name={showPw2 ? "visibility-off" : "visibility"}
                        size={20}
                        color={TEAL_TEXT}
                      />
                    </Pressable>
                  </View>
                  {!pwMatch && confirm.length > 0 && (
                    <Text style={styles.errorSmall}>
                      Passwords don’t match.
                    </Text>
                  )}

                  {/* Name */}
                  <Text style={[styles.label, font600]}>Name</Text>
                  <View style={styles.inputRow}>
                    <MaterialIcons
                      name="person-outline"
                      size={20}
                      color={TEAL_TEXT}
                    />
                    <TextInput
                      style={[styles.input, font500]}
                      placeholder="Enter your name"
                      placeholderTextColor="#0E4B4B99"
                      autoCapitalize="words"
                      textContentType="name"
                      returnKeyType="next"
                      value={name}
                      onChangeText={setName}
                    />
                  </View>

                  {/* Contact Number */}
                  <Text style={[styles.label, font600]}>Contact Number</Text>
                  <View style={styles.inputRow}>
                    <MaterialIcons
                      name="phone-android"
                      size={20}
                      color={TEAL_TEXT}
                    />
                    <TextInput
                      style={[styles.input, font500]}
                      placeholder="Enter your 12-digit number starting with 03"
                      placeholderTextColor="#0E4B4B99"
                      keyboardType="phone-pad"
                      maxLength={12}
                      value={contact}
                      onChangeText={onChangeContact}
                      returnKeyType="done"
                    />
                  </View>
                  {contact.length > 0 && !contactValid && (
                    <Text style={styles.errorSmall}>
                      Number must start with 03 and be 12 digits.
                    </Text>
                  )}

                  {/* Primary CTA */}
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
                    <Text style={[styles.primaryText, font600]}>Sign Up</Text>
                  </Pressable>
                </View>

                {/* Footer */}
                <View style={styles.footerRow}>
                  <Text style={[styles.footerMuted, font500]}>
                    Already have an account?{" "}
                  </Text>
                  <Pressable onPress={() => navigation?.navigate?.("Login")}>
                    <Text style={[styles.footerAction, font600]}>Sign In</Text>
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

  // Center align
  centerWrap: {
    flexGrow: 1,
    justifyContent: "center",
    paddingBottom: 24,
  },

  // Horizontal padding for the column
  stack: { paddingHorizontal: 16 },

  // Hero
  hero: { alignItems: "center", marginBottom: 10 },
  heroTitle: {
    color: WHITE,
    fontSize: 24,
    lineHeight: 28,
    textAlign: "center",
  },
  heroSub: { color: WHITE, opacity: 0.9, marginTop: 2, textAlign: "center" },

  // Card container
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

  // Field label
  label: { color: TEAL_TEXT, marginTop: 8, marginBottom: 6, fontSize: 13 },

  // Input row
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

  // Primary CTA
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

  // Small inline error text
  errorSmall: {
    color: ERROR,
    marginTop: -2,
    marginBottom: 6,
    fontSize: 12,
  },

  footerRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 18,
  },
  footerMuted: { color: WHITE, opacity: 0.9 },
  footerAction: { color: ORANGE, textDecorationLine: "underline" },
});
