import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Platform,
  Animated,
  FlatList,
  BackHandler,
} from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialIcons } from "@expo/vector-icons";
import {
  useFonts,
  Inter_500Medium,
  Inter_600SemiBold,
} from "@expo-google-fonts/inter";
import TaskResultModal from "../components/TaskResultModal";
import { Audio } from "expo-av";
import { setTaskComplete } from "../store/completionStore";
import { awardForTask, getBadgeMeta } from "../store/badgeStore";

// My palette
const BG_TOP = "#08393B";
const BG_BOTTOM = "#369397";
const PANEL = "#F2ECE2";
const WHITE = "#FFFFFF";
const TEAL_TEXT = "#0E4B4B";
const ORANGE = "#D96A22";
const GREEN = "#2E7D32";
const RED = "#B93A2F";

// Game constants
const TIMER_SECS = 40;
const MAX_CHECKS = 3;
const shuffle = (a) => [...a].sort(() => Math.random() - 0.5);

// the task badge id for this screen from data/badges.js
const TASK_BADGE_ID = "storm_shield";

// icons from MaterialIcons
const TILE_POOL = [
  { label: "Use surge protectors", kind: "safe", icon: "bolt" },
  { label: "Unplug sensitive electronics", kind: "safe", icon: "power" },
  { label: "Avoid corded phones", kind: "safe", icon: "phone" },
  { label: "Stay away from windows", kind: "safe", icon: "window" },
  {
    label: "Keep flashlights & batteries ready",
    kind: "safe",
    icon: "flashlight-on",
  },
  {
    label: "Run a generator indoors",
    kind: "unsafe",
    icon: "home-repair-service",
  },
  { label: "Take a shower during storm", kind: "unsafe", icon: "shower" },
  { label: "Stand under tall trees outside", kind: "unsafe", icon: "park" },
];

// static sounds
const sfxCorrect = require("../assets/sounds/correct.mp3");
const sfxWrong = require("../assets/sounds/wrong.mp3");

export default function ThunderstormSafetyScreen() {
  const navigation = useNavigation();

  const [fontsLoaded] = useFonts({ Inter_500Medium, Inter_600SemiBold });
  const font500 = fontsLoaded ? { fontFamily: "Inter_500Medium" } : null;
  const font600 = fontsLoaded ? { fontFamily: "Inter_600SemiBold" } : null;

  const [tiles, setTiles] = useState([]);
  const [answers, setAnswers] = useState({});
  const [feedback, setFeedback] = useState({});
  const [timeLeft, setTimeLeft] = useState(TIMER_SECS);
  const [checksLeft, setChecksLeft] = useState(MAX_CHECKS);
  const [showResult, setShowResult] = useState(false);

  // badge payload for TaskResultModal
  const [badgeResult, setBadgeResult] = useState(null);

  // Timers & guards
  const timerRef = useRef(null);
  const aliveRef = useRef(true);
  const feedbackTimerRef = useRef(null); // clears feedback after 1s
  const stampedRef = useRef(false); // avoid double-stamping completion

  const correctRef = useRef(null);
  const wrongRef = useRef(null);
  const play = async (ok) => {
    try {
      const snd = ok ? correctRef.current : wrongRef.current;
      if (!snd) return;
      await snd.setStatusAsync({ volume: 1.0, isMuted: false });
      await snd.replayAsync();
    } catch {}
  };

  // preload sounds once
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await Audio.setAudioModeAsync({
          playsInSilentModeIOS: true,
          shouldDuckAndroid: false,
          playThroughEarpieceAndroid: false,
        });
        const c = new Audio.Sound();
        const w = new Audio.Sound();
        await c.loadAsync(sfxCorrect);
        await w.loadAsync(sfxWrong);
        if (!mounted) {
          c.unloadAsync();
          w.unloadAsync();
          return;
        }
        correctRef.current = c;
        wrongRef.current = w;
      } catch {}
    })();
    return () => {
      correctRef.current?.unloadAsync?.();
      wrongRef.current?.unloadAsync?.();
    };
  }, []);

  // pulse animation helpers
  const pulseMap = useRef({});
  const pulsingNow = useRef({});
  const pulseFor = (label) => {
    if (!pulseMap.current[label])
      pulseMap.current[label] = new Animated.Value(1);
    return pulseMap.current[label];
  };
  const pulse = (label) => {
    if (pulsingNow.current[label]) return;
    pulsingNow.current[label] = true;
    const v = pulseFor(label);
    v.stopAnimation();
    Animated.sequence([
      Animated.timing(v, {
        toValue: 1.06,
        duration: 110,
        useNativeDriver: true,
      }),
      Animated.timing(v, { toValue: 1, duration: 110, useNativeDriver: true }),
    ]).start(() => (pulsingNow.current[label] = false));
  };

  // game setup helpers
  const goalFor = (t) => t.kind === "safe"; // "YES" should be chosen for "safe"

  // picks 8 tiles with random YES/NO answers, and reset feedback/timers
  const startNew = () => {
    const picked = shuffle(TILE_POOL).slice(0, 8);
    const init = {};
    picked.forEach((t) => (init[t.label] = Math.random() < 0.5));
    setTiles(picked);
    setAnswers(init);
    setFeedback({});
    setChecksLeft(MAX_CHECKS);
    setTimeLeft(TIMER_SECS);
    setShowResult(false);
    stampedRef.current = false;
    setBadgeResult(null);
    clearTimeout(feedbackTimerRef.current);
  };

  useEffect(() => {
    startNew();
  }, []);

  // stop timers, stamps completion if ALL correct
  const endRound = async (optionalScore) => {
    clearInterval(timerRef.current);
    clearTimeout(feedbackTimerRef.current);

    const total = tiles.length || 0;
    const score =
      typeof optionalScore === "number" ? optionalScore : scoreNow();

    // stamp completion once if passed
    if (total > 0 && score === total && !stampedRef.current) {
      stampedRef.current = true;
      try {
        await setTaskComplete("ThunderstormSafety");
      } catch (e) {
        // non-fatal if storage fails
      }

      setBadgeResult({
        task: {
          id: TASK_BADGE_ID,
          isNew: false,
          meta: getBadgeMeta(TASK_BADGE_ID),
        },
        derivedFresh: [],
      });

      // award task badge and collect any newly unlocked generic badges
      try {
        const payload = await awardForTask(TASK_BADGE_ID);
        setBadgeResult({
          task: { ...payload.task, meta: getBadgeMeta(payload.task.id) },
          derivedFresh: payload.derivedFresh.map(getBadgeMeta),
        });
      } catch {}
    }

    setShowResult(true);
  };

  // countdown timer
  useEffect(() => {
    if (showResult) return;
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      if (!aliveRef.current) return;
      setTimeLeft((s) => {
        if (s <= 1) {
          endRound(); // timeout with current score
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [showResult, tiles]);

  useFocusEffect(
    React.useCallback(() => {
      aliveRef.current = true;
      const back = () => {
        clearInterval(timerRef.current);
        clearTimeout(feedbackTimerRef.current);
        aliveRef.current = false;
        setShowResult(false);
        navigation.navigate("Tasks");
        return true;
      };
      const sub = BackHandler.addEventListener("hardwareBackPress", back);
      return () => {
        clearInterval(timerRef.current);
        clearTimeout(feedbackTimerRef.current);
        aliveRef.current = false;
        setShowResult(false);
        sub.remove();
      };
    }, [navigation])
  );

  // ----- User interactions -----

  /**
   * onToggle(label)
   * Toggles a chip YES/NO and plays a tiny pulse animation.
   */
  const onToggle = (label) => {
    setAnswers((s) => ({ ...s, [label]: !s[label] }));
    pulse(label);
  };

  /**
   * computeFeedback()
   * Compares user's YES/NO selections against the "safe" goal.
   * Returns { fb: per-tile status, correct: number correct }.
   */
  const computeFeedback = () => {
    const fb = {};
    let correct = 0;
    tiles.forEach((t) => {
      const ok = answers[t.label] === goalFor(t);
      fb[t.label] = ok ? "ok" : "bad";
      if (ok) correct += 1;
    });
    return { fb, correct };
  };

  /**
   * scoreNow()
   * Quick score calculator without mutating feedback.
   */
  const scoreNow = () => {
    let s = 0;
    tiles.forEach((t) => {
      if (answers[t.label] === goalFor(t)) s += 1;
    });
    return s;
  };

  /**
   * checkSetup()
   * Uses one "check": paints per-tile feedback.
   * - If all correct: immediate win -> stamp completion and end round.
   * - Otherwise: show red/green for 1 second, decrement checks.
   *   If checks run out: end round with current score.
   */
  const checkSetup = () => {
    if (checksLeft <= 0 || showResult) return;

    const { fb, correct } = computeFeedback();
    const allCorrect = correct === tiles.length;

    setFeedback(fb);

    if (allCorrect) {
      play(true);
      endRound(correct); // finalize with perfect score (stamps completion)
      return;
    }

    // Mistakes present: show feedback briefly (1s), then clear.
    play(false);
    clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => setFeedback({}), 1000);

    setChecksLeft((prev) => {
      const next = Math.max(0, prev - 1);
      if (next === 0) {
        endRound(); // out of checks -> finalize with current score
      }
      return next;
    });
  };

  /**
   * onPlayAgain()
   * Resets the round.
   */
  const onPlayAgain = () => {
    clearTimeout(feedbackTimerRef.current);
    startNew();
  };

  /**
   * goBackToTasks()
   * Cancels timers and returns to Tasks.
   */
  const goBackToTasks = () => {
    clearInterval(timerRef.current);
    clearTimeout(feedbackTimerRef.current);
    aliveRef.current = false;
    setShowResult(false);
    navigation.navigate("Tasks");
  };

  // ----- Render helpers -----
  const renderTile = ({ item }) => {
    const val = !!answers[item.label]; // true => YES, false => NO
    const fb = feedback[item.label];
    const isOk = fb === "ok";
    const isBad = fb === "bad";
    const pulseVal = pulseFor(item.label);

    return (
      <View
        style={[
          styles.tileWrap,
          isOk && styles.okWrap,
          isBad && styles.badWrap,
        ]}
      >
        <View style={styles.tile}>
          <View style={styles.iconTitleRow}>
            <MaterialIcons name={item.icon} size={18} color={TEAL_TEXT} />
            <Text style={[styles.tileLabel, font500]} numberOfLines={3}>
              {item.label}
            </Text>
          </View>

          <Animated.View
            style={{ alignSelf: "flex-end", transform: [{ scale: pulseVal }] }}
          >
            <Pressable
              onPress={() => onToggle(item.label)}
              style={({ pressed }) => [
                styles.choiceChip,
                val ? styles.yesChip : styles.noChip,
                pressed && { opacity: 0.96 },
              ]}
              android_ripple={{
                color: "rgba(255,255,255,0.25)",
                borderless: true,
              }}
              hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
            >
              <Text
                style={[
                  styles.choiceTxt,
                  font600,
                  val ? { color: WHITE } : { color: ORANGE },
                ]}
              >
                {val ? "YES" : "NO"}
              </Text>
            </Pressable>
          </Animated.View>
        </View>
      </View>
    );
  };

  // ----- UI -----
  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safeArea}>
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
                onPress={goBackToTasks}
                style={({ pressed }) => [
                  styles.headerBack,
                  pressed && { opacity: 0.9 },
                ]}
                android_ripple={{ color: "rgba(255,255,255,0.2)" }}
                hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
              >
                <MaterialIcons name="arrow-back" size={22} color={WHITE} />
              </Pressable>

              <Text style={[styles.headerTitle, font600]} numberOfLines={1}>
                Thunderstorm Power Safety
              </Text>

              <View style={styles.headerRight}>
                <View style={styles.chip}>
                  <MaterialIcons name="timer" size={16} color={WHITE} />
                  <Text style={[styles.chipTxt, font600]}>{timeLeft}s</Text>
                </View>
                <View style={[styles.chip, { marginTop: 6 }]}>
                  <Text style={[styles.chipTxt, font600]}>
                    {checksLeft} {checksLeft === 1 ? "check" : "checks"}
                  </Text>
                </View>
              </View>
            </LinearGradient>
          </View>
        </View>

        {/* Instructions */}
        <View style={styles.prompt}>
          <Text style={[styles.promptTxt, font500]}>
            Mark each action with <Text style={{ fontWeight: "800" }}>YES</Text>{" "}
            or <Text style={{ fontWeight: "800" }}>NO</Text> depending on
            whether it’s safe during a thunderstorm. You have 3 checks to get
            everything right.
          </Text>
        </View>

        {/* Grid + footer button */}
        <FlatList
          data={tiles}
          keyExtractor={(i, idx) => `${i.label}-${idx}`}
          renderItem={renderTile}
          numColumns={2}
          columnWrapperStyle={{ justifyContent: "space-between" }}
          contentContainerStyle={{
            paddingHorizontal: 12,
            paddingTop: 12,
            paddingBottom: 12,
            flexGrow: 1,
          }}
          ListFooterComponent={
            <View style={styles.footerRow}>
              <Pressable
                onPress={checkSetup}
                disabled={checksLeft <= 0 || showResult}
                style={({ pressed }) => [
                  styles.checkBtn,
                  (checksLeft <= 0 || showResult) && { opacity: 0.5 },
                  pressed && { opacity: 0.92 },
                ]}
                android_ripple={{ color: "rgba(255,255,255,0.2)" }}
                hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
              >
                <MaterialIcons name="check-circle" size={20} color={WHITE} />
                <Text style={[styles.checkTxt, font600]}>Check Setup</Text>
              </Pressable>
            </View>
          }
          showsVerticalScrollIndicator={false}
        />

        {/* Result modal */}
        <TaskResultModal
          visible={showResult}
          success={scoreNow() === tiles.length}
          score={scoreNow()}
          total={tiles.length}
          onPlayAgain={onPlayAgain}
          onBackToTasks={goBackToTasks}
          // ✅ badges for this run
          badgeResult={badgeResult}
        />
      </LinearGradient>
    </SafeAreaView>
  );
}

const TILE_H = 120;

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
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  headerBack: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
    marginRight: 8,
  },
  headerTitle: { flex: 1, color: WHITE, fontSize: 20, lineHeight: 24 },
  headerRight: { alignItems: "flex-end", justifyContent: "center" },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.18)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  chipTxt: { color: WHITE, fontSize: 13 },

  prompt: {
    backgroundColor: PANEL,
    marginHorizontal: 12,
    marginTop: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  promptTxt: { color: TEAL_TEXT, fontSize: 14 },

  tileWrap: {
    width: "48%",
    marginBottom: 12,
    borderRadius: 14,
    backgroundColor: WHITE,
    shadowColor: "#00000016",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 2,
  },
  tile: {
    minHeight: TILE_H,
    borderRadius: 14,
    padding: 12,
    justifyContent: "space-between",
  },
  iconTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  tileLabel: { color: "#222", fontSize: 14, flex: 1 },

  choiceChip: {
    alignSelf: "flex-end",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: ORANGE,
  },
  yesChip: { backgroundColor: ORANGE },
  noChip: { backgroundColor: "#F1F1F1" },
  choiceTxt: { fontSize: 13 },

  okWrap: { borderWidth: 2, borderColor: GREEN, backgroundColor: "#EAF6EC" },
  badWrap: { borderWidth: 2, borderColor: RED, backgroundColor: "#FBEAEA" },

  footerRow: { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 12 },
  checkBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: ORANGE,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  checkTxt: { color: WHITE, fontSize: 15 },
});
