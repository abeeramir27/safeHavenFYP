// screens/ChatbotScreen.js
// Requires: @google/genai  +  expo-secure-store
// npm i @google/genai
// npx expo install expo-secure-store

import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Modal,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons, FontAwesome5 } from "@expo/vector-icons";
import {
  useFonts,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";
import * as SecureStore from "expo-secure-store";
import { FunctionCallingConfigMode, GoogleGenAI } from "@google/genai";
import { GENAI_KEY_NAME } from "../util/secureStore";

// ---------- Brand palette ----------
const BG_TOP = "#08393B";
const BG_BOTTOM = "#369397";
const PANEL = "#F2ECE2";
const WHITE = "#FFFFFF";
const TEAL_TEXT = "#0E4B4B";
const ORANGE = "#D96A22";

// ---------- Secure key handling ----------
const KEY_NAME = GENAI_KEY_NAME;
async function setGeminiKey(k) {
  if (!k) throw new Error("Invalid key");
  await SecureStore.setItemAsync(KEY_NAME, k);
}
async function getGeminiKey() {
  const k = await SecureStore.getItemAsync(KEY_NAME);
  if (!k) throw new Error("Gemini API key not set");
  return k;
}

// ---------- Pakistan resources ----------
const RESOURCES_PK = {
  emergency: {
    national: [{ name: "Rescue 1122 (nationwide)", number: "1122" }],
    federal: [
      {
        name: "NDMA (UAN)",
        number: "+92-51-111-157-157",
        whatsapp: "+92-300-0881641",
      },
    ],
  },
};
function getOfficialContacts(params = {}) {
  return [
    ...RESOURCES_PK.emergency.national,
    ...RESOURCES_PK.emergency.federal,
  ];
}

// ---------- Safety + Scope ----------
const SYSTEM_SCOPE = `
You are SafeHaven’s Disaster Preparedness Assistant for Pakistan.
Scope: ONLY answer questions about disaster preparedness, safety guidelines, first-aid, emergency contacts, alerts, and official resources WITHIN Pakistan.
If out-of-scope, refuse politely.
`;

// Helper to extract text
function pickText(resp) {
  if (!resp) return "";
  if (typeof resp.text === "string") return resp.text;
  if (typeof resp.outputText === "string") return resp.outputText;
  const parts = resp.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    return parts
      .map((p) => p.text || "")
      .join("")
      .trim();
  }
  return "";
}

// Extract first functionCall
function firstFunctionCall(resp) {
  const fc = resp?.functionCalls?.[0];
  if (fc) return fc;
  const parts = resp?.candidates?.[0]?.content?.parts || [];
  return parts.find((p) => p.functionCall)?.functionCall || null;
}

// Main chat -> Gemini
// Main chat -> Gemini
async function askGemini(history, { province } = {}) {
  const ai = new GoogleGenAI({ apiKey: await getGeminiKey() });

  const contents = history.map((m) => ({
    role: m.from === "bot" ? "model" : "user",
    parts: [{ text: m.text }],
  }));

  let r1 = await ai.models.generateContent({
    model: "gemini-2.0-flash",
    systemInstruction: SYSTEM_SCOPE,
    contents,
    config: {
      toolConfig: {
        functionCallingConfig: {
          mode: FunctionCallingConfigMode.ANY,
          allowedFunctionNames: ["getOfficialContacts"],
        },
      },
      tools: [
        {
          functionDeclarations: [
            {
              name: "getOfficialContacts",
              description: "Return official Pakistani emergency contacts.",
              parametersJsonSchema: {
                type: "object",
                properties: {
                  province: { type: "string" },
                },
              },
            },
          ],
        },
      ],
    },
  });

  const fc = firstFunctionCall(r1);
  if (fc) {
    const toolResult =
      fc.name === "getOfficialContacts"
        ? getOfficialContacts({ province, ...(fc.args || {}) })
        : { error: "Unknown function" };

    // ✅ FIX: proper functionResponse shape for Node SDK
    const r2 = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      systemInstruction: SYSTEM_SCOPE,
      contents: [
        ...contents,
        {
          role: "model",
          parts: [{ functionCall: { name: fc.name, args: fc.args } }],
        },
        {
          role: "function",
          parts: [
            {
              functionResponse: {
                name: fc.name,
                response: {
                  name: fc.name,
                  response: toolResult,
                },
              },
            },
          ],
        },
      ],
    });

    return pickText(r2);
  }

  return pickText(r1);
}
// ---------- UI ----------
let SESSION_MESSAGES = [];

function TypingDots() {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(a, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(a, {
          toValue: 0,
          duration: 900,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [a]);
  const scale = a.interpolate({ inputRange: [0, 1], outputRange: [1, 1.2] });
  return (
    <Animated.View
      style={{ transform: [{ scale }], flexDirection: "row", gap: 4 }}
    >
      <View style={styles.dot} />
      <View style={styles.dot} />
      <View style={styles.dot} />
    </Animated.View>
  );
}

export default function ChatbotScreen({ navigation }) {
  const [fontsLoaded] = useFonts({ Inter_500Medium, Inter_600SemiBold });
  const fontBody = fontsLoaded ? { fontFamily: "Inter_500Medium" } : null;
  const fontTitle = fontsLoaded ? { fontFamily: "Inter_600SemiBold" } : null;

  const [messages, setMessages] = useState(
    SESSION_MESSAGES.length
      ? SESSION_MESSAGES
      : [
          {
            id: "sys-1",
            from: "bot",
            text: "Hey! I’m Aegis. Ask me about disaster preparedness in Pakistan.",
          },
        ]
  );
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [hasKey, setHasKey] = useState(false);
  const listRef = useRef(null);
  const busyRef = useRef(false);

  useEffect(() => {
    const initKey = async () => {
      try {
        await setGeminiKey(GENAI_KEY_NAME); // set key automatically
        setHasKey(true);
      } catch (err) {
        console.error("Error setting Gemini key:", err);
      }
    };
    initKey();
  }, []);

  useEffect(() => {
    SESSION_MESSAGES = messages;
  }, [messages]);

  useEffect(() => {
    (async () => {
      try {
        await getGeminiKey();
        setHasKey(true);
      } catch {
        setHasKey(false);
      }
    })();
  }, []);

  const close = () => navigation.goBack();
  const openKeyModal = () => {
    setKeyInput("");
    setShowKeyModal(true);
  };
  const saveKey = async () => {
    try {
      const k = keyInput.trim();
      if (!k)
        return Alert.alert("Missing key", "Please paste your Gemini API key.");
      await setGeminiKey(k);
      setHasKey(true);
      setShowKeyModal(false);
      Alert.alert("Saved", "Gemini key stored securely.");
    } catch (e) {
      Alert.alert("Error", String(e?.message || e));
    }
  };

  const send = async () => {
    if (busyRef.current) return;
    const t = input.trim();
    if (!t) return;

    const userMsg = { id: `u-${Date.now()}`, from: "user", text: t };
    setMessages((m) => [...m, userMsg]);
    setInput("");
    requestAnimationFrame(() =>
      listRef.current?.scrollToEnd({ animated: true })
    );

    try {
      await getGeminiKey();
    } catch {
      setMessages((m) => [
        ...m,
        {
          id: `b-${Date.now()}`,
          from: "bot",
          text: "Tap the key icon 🔑 to set your Gemini API key.",
        },
      ]);
      return;
    }

    setTyping(true);
    busyRef.current = true;
    try {
      const reply = await askGemini([...messages, userMsg], {
        province: undefined,
      });
      setMessages((m) => [
        ...m,
        {
          id: `b-${Date.now()}`,
          from: "bot",
          text: reply || "Sorry—no response.",
        },
      ]);
    } catch (e) {
      setMessages((m) => [
        ...m,
        { id: `b-${Date.now()}`, from: "bot", text: "Gemini call failed." },
      ]);
      Alert.alert("Error", String(e?.message || e));
      console.log(e?.message || e);
    } finally {
      setTyping(false);
      busyRef.current = false;
      requestAnimationFrame(() =>
        listRef.current?.scrollToEnd({ animated: true })
      );
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <LinearGradient colors={[BG_TOP, BG_BOTTOM]} style={styles.gradient}>
        {/* Header */}
        <View style={styles.headerChrome}>
          <LinearGradient
            colors={["#E0712D", "#D45E1B"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.headerBar}
          >
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <FontAwesome5 name="robot" size={18} color={WHITE} />
              <Text style={[styles.headerText, fontTitle]}>Aegis</Text>
            </View>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              {/* <Pressable onPress={openKeyModal} style={styles.headerAction}>
                <MaterialIcons name="vpn-key" size={22} color={WHITE} />
                <Text style={[styles.headerActionText, fontTitle]}>
                  {hasKey ? "Key" : "Add Key"}
                </Text>
              </Pressable> */}
              <Pressable onPress={close} style={styles.headerAction}>
                <MaterialIcons name="close" size={22} color={WHITE} />
                <Text style={[styles.headerActionText, fontTitle]}>Close</Text>
              </Pressable>
            </View>
          </LinearGradient>
        </View>

        {/* Chat area */}
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
        >
          <View style={styles.chatPanel}>
            <FlatList
              ref={listRef}
              data={messages}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <View
                  style={[
                    styles.msgRow,
                    item.from === "user" ? styles.right : styles.left,
                  ]}
                >
                  <View
                    style={[
                      styles.bubble,
                      item.from === "user"
                        ? styles.userBubble
                        : styles.botBubble,
                    ]}
                  >
                    <Text
                      style={[
                        styles.msgText,
                        item.from === "user" ? styles.userText : styles.botText,
                        fontBody,
                      ]}
                    >
                      {item.text}
                    </Text>
                  </View>
                </View>
              )}
              contentContainerStyle={{ padding: 12 }}
              onContentSizeChange={() =>
                listRef.current?.scrollToEnd({ animated: true })
              }
            />

            {typing && (
              <View
                style={[styles.msgRow, styles.left, { paddingHorizontal: 12 }]}
              >
                <View
                  style={[
                    styles.bubble,
                    styles.botBubble,
                    { paddingVertical: 10 },
                  ]}
                >
                  <TypingDots />
                </View>
              </View>
            )}

            {/* Composer */}
            <View style={styles.composer}>
              <TextInput
                style={[styles.input, fontBody]}
                value={input}
                onChangeText={setInput}
                placeholder="Ask about floods, heatwaves, 1122…"
                placeholderTextColor="rgba(14,75,75,0.6)"
                returnKeyType="send"
                onSubmitEditing={send}
              />
              <Pressable onPress={send} style={styles.sendBtn}>
                <MaterialIcons name="send" size={20} color={WHITE} />
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </LinearGradient>

      {/* API Key Modal */}
      <Modal
        visible={showKeyModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowKeyModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={[{ fontSize: 18, color: TEAL_TEXT }, fontTitle]}>
              Paste Gemini API Key
            </Text>
            <TextInput
              value={keyInput}
              onChangeText={setKeyInput}
              placeholder="AIzaSy... (keep private)"
              style={[styles.keyInput, { color: TEAL_TEXT }]}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <View
              style={{
                flexDirection: "row",
                justifyContent: "flex-end",
                gap: 10,
              }}
            >
              <Pressable
                onPress={() => setShowKeyModal(false)}
                style={styles.modalBtnSecondary}
              >
                <Text style={{ color: TEAL_TEXT }}>Cancel</Text>
              </Pressable>
              <Pressable onPress={saveKey} style={styles.modalBtnPrimary}>
                <Text style={{ color: WHITE }}>Save Key</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ---------- Styles ----------
const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: BG_TOP },
  gradient: { flex: 1 },
  headerChrome: {
    width: "100%",
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    overflow: "hidden",
  },
  headerBar: {
    width: "100%",
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerText: { color: WHITE, fontSize: 20, marginLeft: 8 },
  headerAction: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  headerActionText: { color: WHITE, fontSize: 16, marginLeft: 6 },
  chatPanel: {
    flex: 1,
    margin: 16,
    borderRadius: 16,
    backgroundColor: "rgba(242,236,226,0.75)",
  },
  msgRow: { width: "100%", marginVertical: 4 },
  left: { alignItems: "flex-start" },
  right: { alignItems: "flex-end" },
  bubble: {
    maxWidth: "90%",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
  },
  botBubble: { backgroundColor: WHITE, borderTopLeftRadius: 8 },
  userBubble: { backgroundColor: "#0A4D50", borderTopRightRadius: 8 },
  botText: { color: TEAL_TEXT, fontSize: 18 },
  userText: { color: WHITE, fontSize: 18 },
  composer: {
    flexDirection: "row",
    alignItems: "center",
    padding: 10,
    backgroundColor: PANEL,
  },
  input: {
    flex: 1,
    height: 50,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: WHITE,
    color: TEAL_TEXT,
    fontSize: 17,
  },
  sendBtn: {
    marginLeft: 10,
    backgroundColor: ORANGE,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: TEAL_TEXT },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalCard: {
    width: "100%",
    borderRadius: 14,
    backgroundColor: PANEL,
    padding: 16,
  },
  keyInput: {
    height: 48,
    backgroundColor: WHITE,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  modalBtnSecondary: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.06)",
  },
  modalBtnPrimary: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: ORANGE,
  },
});
