import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { Audio } from "expo-av";

import SplashScreen from "./views/SplashScreen";
import LoginScreen from "./views/LoginScreen";
import RegisterScreen from "./views/RegisterScreen";
import HomeScreen from "./views/HomeScreen";
import TasksScreen from "./views/TasksScreen";
import QuizChallengeScreen from "./views/QuizChallengeScreen";
import EmergencyKitBuilderScreen from "./views/EmergencyKitBuilderScreen";
import FloodHomePrepScreen from "./views/FloodHomePrepScreen";
import HeatwaveFirstAidScreen from "./views/HeatwaveFirstAidScreen";
import ThunderstormSafetyScreen from "./views/ThunderstormSafetyScreen";
import ShelterDecisionQuizScreen from "./views/ShelterDecisionQuizScreen";
import FloodChecklistScreen from "./views/FloodChecklistScreen";
import HeatwaveChecklistScreen from "./views/HeatwaveChecklistScreen";
import StormChecklistScreen from "./views/StormChecklistScreen";
import FogSmogChecklistScreen from "./views/FogSmogChecklistScreen";
import AlertsScreen from "./views/AlertsScreen";
import AlertDetailsScreen from "./views/AlertDetailsScreen";
import UserReportedAlertsScreen from "./views/UserReportedAlertsScreen";
import ReportScreen from "./views/ReportScreen";
import PerformanceScreen from "./views/PerformanceScreen";
import SafetyGuidelinesScreen from "./views/SafetyGuidelinesScreen";
import ResourceHubScreen from "./views/ResourceHubScreen";
import ChatbotScreen from "./views/ChatbotScreen";
import { recordDailyUseAndCheckBadges } from "./store/badgeStore";

const Stack = createNativeStackNavigator();

export default function App() {
  useEffect(() => {
    // records today for streaks and reawarding derived badges
    recordDailyUseAndCheckBadges();
  }, []);
  useEffect(() => {
    (async () => {
      try {
        await Audio.setAudioModeAsync({
          playsInSilentModeIOS: true,
          shouldDuckAndroid: false, // dont reduce our volume
          playThroughEarpieceAndroid: false, // route to loudspeaker
          interruptionModeAndroid: Audio.INTERRUPTION_MODE_ANDROID_DO_NOT_MIX,
          interruptionModeIOS: Audio.INTERRUPTION_MODE_IOS_DO_NOT_MIX,
          staysActiveInBackground: false,
          allowsRecordingIOS: false,
        });
      } catch {}
    })();
  }, []);
  return (
    <NavigationContainer>
      {/* light text over the teal gradient */}
      <StatusBar style="light" />

      <Stack.Navigator
        initialRouteName="Splash"
        screenOptions={{ headerShown: false }}
      >
        <Stack.Screen name="Login" component={LoginScreen} />

        <Stack.Screen name="Home" component={HomeScreen} />

        <Stack.Screen
          name="Register"
          component={RegisterScreen}
          options={{
            headerShown: true,
            title: "",
            headerTransparent: true,
            headerTintColor: "#fff",
          }}
        />

        <Stack.Screen name="Splash" component={SplashScreen} />
        <Stack.Screen name="Tasks" component={TasksScreen} />
        <Stack.Screen name="QuizChallenge" component={QuizChallengeScreen} />
        <Stack.Screen
          name="EmergencyKitBuilder"
          component={EmergencyKitBuilderScreen}
        />
        <Stack.Screen name="FloodHomePrep" component={FloodHomePrepScreen} />
        <Stack.Screen
          name="HeatwaveFirstAid"
          component={HeatwaveFirstAidScreen}
        />
        <Stack.Screen
          name="ThunderstormSafety"
          component={ThunderstormSafetyScreen}
        />
        <Stack.Screen
          name="ShelterDecisionQuiz"
          component={ShelterDecisionQuizScreen}
        />
        <Stack.Screen name="FloodChecklist" component={FloodChecklistScreen} />
        <Stack.Screen
          name="HeatwaveChecklist"
          component={HeatwaveChecklistScreen}
        />
        <Stack.Screen name="StormChecklist" component={StormChecklistScreen} />
        <Stack.Screen
          name="FogSmogChecklist"
          component={FogSmogChecklistScreen}
        />
        <Stack.Screen name="Alerts" component={AlertsScreen} />
        <Stack.Screen name="AlertDetails" component={AlertDetailsScreen} />
        <Stack.Screen
          name="UserReportedAlerts"
          component={UserReportedAlertsScreen}
        />
        <Stack.Screen name="ReportAlerts" component={ReportScreen} />
        <Stack.Screen name="Performance" component={PerformanceScreen} />
        <Stack.Screen
          name="SafetyGuidelines"
          component={SafetyGuidelinesScreen}
        />
        <Stack.Screen name="ResourceHub" component={ResourceHubScreen} />
        <Stack.Screen name="Chatbot" component={ChatbotScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
