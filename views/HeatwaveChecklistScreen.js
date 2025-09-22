// views/HeatwaveChecklistScreen.js — customizable checklist (same design as FloodChecklistScreen)
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  FlatList,
  Modal,
  TextInput,
  Platform,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  useFonts,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";

// Palette
const BG_TOP = "#08393B";
const BG_BOTTOM = "#369397";
const PANEL = "#F2ECE2";
const WHITE = "#FFFFFF";
const ORANGE = "#D96A2F";
const TEAL_TEXT = "#0E4B4B";
const GREEN = "#2E7D32";

const STORAGE_KEY = "heatwaveChecklist_v1";

// Default heatwave steps
const DEFAULT_ITEMS = [
  "Check forecast",
  "Avoid outdoor activity 11am–4pm",
  "Drink water frequently",
  "Have ORS or electrolyte drinks",
  "Wear loose and breathable clothing",
  "Close shades/curtains",
  "Turn on fans or AC",
  "Check on elderly, sick, and isolated neighbors",
].map((label, i) => ({ id: `h_${i}`, label, done: false }));

export default function HeatwaveChecklistScreen({ navigation }) {
  const [fontsLoaded] = useFonts({ Inter_500Medium, Inter_600SemiBold });
  const font500 = fontsLoaded ? { fontFamily: "Inter_500Medium" } : null;
  const font600 = fontsLoaded ? { fontFamily: "Inter_600SemiBold" } : null;

  const [items, setItems] = useState(DEFAULT_ITEMS);
  const [showAdd, setShowAdd] = useState(false);
  const [newLabel, setNewLabel] = useState("");

  // Load saved items
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) setItems(JSON.parse(raw));
      } catch (e) {
        console.warn("Checklist load error", e);
      }
    })();
  }, []);

  const persist = async (next) => {
    setItems(next);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (e) {
      console.warn("Checklist save error", e);
    }
  };

  const toggle = (id) => {
    const next = items.map((it) =>
      it.id === id ? { ...it, done: !it.done } : it
    );
    persist(next);
  };

  const remove = (id) => {
    const next = items.filter((it) => it.id !== id);
    persist(next);
  };

  const addItem = () => {
    const label = newLabel.trim();
    if (!label) return;
    const next = [{ id: `u_${Date.now()}`, label, done: false }, ...items];
    setNewLabel("");
    setShowAdd(false);
    persist(next);
  };

  const clearCompleted = () => {
    persist(items.filter((it) => !it.done));
  };

  const resetDefaults = () => {
    Alert.alert(
      "Reset checklist?",
      "This will replace with the default heatwave checklist items.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: () => persist(DEFAULT_ITEMS),
        },
      ]
    );
  };

  const completed = items.filter((i) => i.done).length;
  const percent = items.length
    ? Math.round((completed / items.length) * 100)
    : 0;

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
                android_ripple={{
                  color: "rgba(255,255,255,0.18)",
                  borderless: false,
                }}
                hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                accessibilityLabel="Back"
              >
                <MaterialIcons name="arrow-back" size={22} color={WHITE} />
              </Pressable>
              <Text style={[styles.headerTitle, font600]} numberOfLines={1}>
                Heatwave Preparedness
              </Text>

              <Pressable
                onPress={() => setShowAdd(true)}
                style={styles.headerIconBtn}
                android_ripple={{
                  color: "rgba(255,255,255,0.18)",
                  borderless: true,
                }}
                accessibilityLabel="Add item"
              >
                <MaterialIcons name="add" size={24} color={WHITE} />
              </Pressable>
            </LinearGradient>
          </View>
        </View>

        {/* Progress strip */}
        <View style={styles.pagePad}>
          <View style={styles.progressCard}>
            <Text style={[styles.progressTitle, font600]}>
              {percent}% Complete
            </Text>
            <Text style={[styles.progressSub, font500]}>
              {completed} of {items.length} items
            </Text>
            <View style={styles.progressBarBg}>
              <View
                style={[styles.progressBarFill, { width: `${percent}%` }]}
              />
            </View>
          </View>

          {/* Actions row */}
          <View style={styles.actionsRow}>
            <Pressable
              style={styles.actionBtn}
              onPress={clearCompleted}
              accessibilityLabel="Clear completed"
            >
              <MaterialIcons name="done-all" size={18} color={WHITE} />
              <Text style={[styles.actionText, font600]}>Clear Completed</Text>
            </Pressable>
            <Pressable
              style={styles.actionBtn}
              onPress={resetDefaults}
              accessibilityLabel="Reset to defaults"
            >
              <MaterialIcons name="restart-alt" size={18} color={WHITE} />
              <Text style={[styles.actionText, font600]}>Reset</Text>
            </Pressable>
          </View>

          {/* List */}
          <FlatList
            data={items}
            keyExtractor={(it) => it.id}
            contentContainerStyle={{ paddingBottom: 28 }}
            renderItem={({ item }) => (
              <View style={styles.itemRow}>
                <Pressable
                  onPress={() => toggle(item.id)}
                  style={styles.left}
                  accessibilityLabel="Toggle"
                >
                  {item.done ? (
                    <MaterialIcons name="check-box" size={22} color={GREEN} />
                  ) : (
                    <MaterialIcons
                      name="check-box-outline-blank"
                      size={22}
                      color={ORANGE}
                    />
                  )}
                  <Text
                    style={[
                      styles.itemText,
                      item.done && {
                        textDecorationLine: "line-through",
                        opacity: 0.6,
                      },
                      font500,
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => remove(item.id)}
                  hitSlop={8}
                  accessibilityLabel="Delete item"
                >
                  <MaterialIcons
                    name="delete-outline"
                    size={22}
                    color="#9C3B10"
                  />
                </Pressable>
              </View>
            )}
          />
        </View>

        {/* Add modal */}
        <Modal
          visible={showAdd}
          transparent
          animationType="fade"
          onRequestClose={() => setShowAdd(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <Text style={[styles.modalTitle, font600]}>
                New checklist item
              </Text>
              <TextInput
                value={newLabel}
                onChangeText={setNewLabel}
                placeholder="e.g., Freeze water bottles"
                placeholderTextColor="#6C8A8A"
                style={[styles.input, font500]}
                autoFocus
              />
              <View style={styles.modalActions}>
                <Pressable
                  onPress={() => setShowAdd(false)}
                  style={[styles.modalBtn, styles.cancelBtn]}
                >
                  <Text style={[styles.modalBtnText, font600]}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={addItem}
                  style={[styles.modalBtn, styles.saveBtn]}
                >
                  <Text style={[styles.modalBtnText, font600]}>Add</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: BG_TOP },
  gradient: { flex: 1 },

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
    paddingHorizontal: 12,
    paddingVertical: 14,
  },
  headerBack: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  headerTitle: { color: WHITE, fontSize: 20, flex: 1 },
  headerIconBtn: { padding: 6, borderRadius: 8, marginLeft: 8 },

  pagePad: { paddingHorizontal: 12, paddingTop: 14, flex: 1 },

  progressCard: {
    backgroundColor: PANEL,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: "#00000066",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  progressTitle: { fontSize: 16, color: TEAL_TEXT },
  progressSub: { fontSize: 12, color: "#356969", marginBottom: 8 },
  progressBarBg: {
    height: 10,
    backgroundColor: "#DFD8C9",
    borderRadius: 999,
    overflow: "hidden",
  },
  progressBarFill: {
    height: "100%",
    backgroundColor: ORANGE,
    borderRadius: 999,
  },

  actionsRow: { flexDirection: "row", gap: 10, marginBottom: 8 },
  actionBtn: {
    backgroundColor: "#0B5E62",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  actionText: { color: WHITE, fontSize: 13 },

  itemRow: {
    backgroundColor: PANEL,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
    shadowColor: "#00000033",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 3,
  },
  left: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  itemText: { fontSize: 16, color: TEAL_TEXT, flexShrink: 1 },

  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    width: "100%",
    backgroundColor: PANEL,
    borderRadius: 16,
    padding: 16,
  },
  modalTitle: { fontSize: 16, color: TEAL_TEXT, marginBottom: 8 },
  input: {
    backgroundColor: WHITE,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: "#123",
    marginBottom: 12,
  },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: 10 },
  modalBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 },
  cancelBtn: { backgroundColor: "#B0BEC5" },
  saveBtn: { backgroundColor: ORANGE },
  modalBtnText: { color: WHITE, fontSize: 14 },
});
