// components/ChatbotNav.js
import React from "react";
import Chatbot from "./Chatbot";

export default function ChatbotNav({
  navigation,
  target = "Chatbot",
  ...rest
}) {
  return <Chatbot onPress={() => navigation.navigate(target)} {...rest} />;
}
