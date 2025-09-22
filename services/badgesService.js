// services/badgesService.js
import {
  collection,
  addDoc,
  getDocs,
  query,
  where,
  deleteDoc,
} from "firebase/firestore";
import { db } from "../firebaseConfig";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getBadgesState, awardBadge, lockAllBadges } from "../store/badgeStore";

const LOCAL_STORAGE_KEY = "@safehaven_badges_v3";

// ✅ Helper: check if badge already exists in Firestore
async function badgeExists(badgeId, userId) {
  const q = query(
    collection(db, "badges_completion"),
    where("badgeId", "==", badgeId),
    where("userId", "==", userId)
  );
  const snapshot = await getDocs(q);
  return !snapshot.empty; // true if exists
}

// ✅ Award a badge
export const completeBadge = async (badgeId, userId = null) => {
  try {
    if (userId) {
      // Logged in → Firestore
      if (await badgeExists(badgeId, userId)) {
        console.log(`⚠️ Badge ${badgeId} already exists for ${userId}`);
        return null;
      }
      const docRef = await addDoc(collection(db, "badges_completion"), {
        badgeId,
        userId,
        unlockedAt: new Date(),
      });
      console.log(`✅ Badge ${badgeId} stored in Firestore`);
      return docRef.id;
    } else {
      // Guest → Local storage
      const res = await awardBadge(badgeId);
      console.log(`✅ Badge ${badgeId} saved locally`);
      return res;
    }
  } catch (error) {
    console.error("❌ Error awarding badge:", error);
    return null;
  }
};

// ✅ Remove a badge
export const uncompleteBadge = async (badgeId, userId = null) => {
  try {
    if (userId) {
      const q = query(
        collection(db, "badges_completion"),
        where("badgeId", "==", badgeId),
        where("userId", "==", userId)
      );
      const snapshot = await getDocs(q);
      await Promise.all(snapshot.docs.map((d) => deleteDoc(d.ref)));

      console.log(`✅ Badge ${badgeId} removed from Firestore`);
      return true;
    } else {
      // Clear everything local & relock
      await lockAllBadges();
      console.log(`✅ Badge ${badgeId} removed locally`);
      return true;
    }
  } catch (error) {
    console.error("❌ Error uncompleting badge:", error);
    return false;
  }
};

// ✅ Get all badges (user’s progress)
export const getUserBadges = async (userId = null) => {
  try {
    if (userId) {
      const q = query(
        collection(db, "badges_completion"),
        where("userId", "==", userId)
      );
      const snapshot = await getDocs(q);

      const badges = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));

      console.log(`📥 Loaded ${badges.length} badges from Firestore`);
      return badges.map((b) => b.badgeId);
    } else {
      const state = await getBadgesState();
      const badges = Object.values(state.badges)
        .filter((b) => b.unlocked)
        .map((b) => b.id);

      console.log(`📥 Loaded ${badges.length} badges from local storage`);
      return badges;
    }
  } catch (error) {
    console.error("❌ Error fetching badges:", error);
    return [];
  }
};

// ✅ Sync local badges to Firestore when user logs in
export const syncLocalBadgesToFirestore = async (userId) => {
  try {
    const state = await getBadgesState();
    const unlockedBadges = Object.values(state.badges).filter(
      (b) => b.unlocked
    );

    if (!unlockedBadges.length) return;

    for (const badge of unlockedBadges) {
      if (!(await badgeExists(badge.id, userId))) {
        await addDoc(collection(db, "badges_completion"), {
          badgeId: badge.id,
          userId,
          unlockedAt: badge.unlockedAt || new Date(),
        });
        console.log(`☁️ Synced badge ${badge.id} to Firestore`);
      } else {
        console.log(`⚠️ Badge ${badge.id} already exists in Firestore`);
      }
    }

    // ✅ Clear local storage after successful sync
    await AsyncStorage.removeItem(LOCAL_STORAGE_KEY);
    console.log("🧹 Local badge storage cleared after sync");
  } catch (error) {
    console.error("❌ Error syncing local badges:", error);
  }
};
