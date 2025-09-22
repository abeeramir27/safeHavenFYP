// /data/badges.js

export const BADGES = [
  // ---- task badges (6 tasks) ----
  {
    id: "kit_master",
    title: "Kit Master",
    description: "Completed the Emergency Kit Builder task.",
    icon: { pack: "MaterialIcons", name: "check-circle" },
    category: "task",
  },
  {
    id: "risk_whiz",
    title: "Risk Whiz",
    description: "Beat the Quiz Challenge: Know Your Risks.",
    icon: { pack: "MaterialIcons", name: "quiz" },
    category: "task",
  },
  {
    id: "flood_ready",
    title: "Flood Ready",
    description: "Finished the Pre-Flood Home Prep task.",
    icon: { pack: "MaterialIcons", name: "water-drop" },
    category: "task",
  },
  {
    id: "heatwave_helper",
    title: "Heatwave Helper",
    description: "Completed Heatwave First Aid.",
    icon: { pack: "MaterialIcons", name: "wb-sunny" },
    category: "task",
  },
  {
    id: "storm_shield",
    title: "Storm Shield",
    description: "Completed Thunderstorm Power Safety.",
    icon: { pack: "MaterialIcons", name: "bolt" },
    category: "task",
  },
  {
    id: "shelter_sensei",
    title: "Shelter Sensei",
    description: "Cleared the Shelter or Evacuate scenarios.",
    icon: { pack: "MaterialIcons", name: "home" },
    category: "task",
  },

  // ---- derived / generic badges ----
  {
    id: "badge_collector_5",
    title: "Badge Collector",
    description: "Earn 5 different badges.",
    icon: { pack: "MaterialIcons", name: "emoji-events" },
    category: "derived",
    rule: { type: "minTaskBadges", count: 5 },
  },
  {
    id: "consistency_5",
    title: "Consistency King",
    description: "Use app daily for 5 days.",
    icon: { pack: "MaterialIcons", name: "calendar-today" },
    category: "derived",
    rule: { type: "streakDays", count: 5 },
  },
  {
    id: "all_tasks_complete",
    title: "All Tasks Complete",
    description: "Complete all core tasks.",
    icon: { pack: "MaterialIcons", name: "military-tech" },
    category: "derived",
    rule: { type: "minTaskBadges", count: "ALL" },
  },
];

export const TASK_TO_BADGE = {
  EmergencyKitBuilderScreen: "kit_master",
  QuizChallengeScreen: "risk_whiz",
  FloodHomePrepScreen: "flood_ready",
  HeatwaveFirstAidScreen: "heatwave_helper",
  ThunderstormSafetyScreen: "storm_shield",
  ShelterDecisionQuizScreen: "shelter_sensei",
};

export const ALL_BADGE_IDS = BADGES.map((b) => b.id);
export const TASK_BADGE_IDS = BADGES.filter((b) => b.category === "task").map(
  (b) => b.id
);
