import { Tabs } from "expo-router";
import { LayoutDashboard, Mail, CalendarCheck, MessageSquare, Star, Store, Users } from "lucide-react-native";
import { colors } from "@/lib/styles";
import NotificationBell from "@/components/NotificationBell";

// The persistent bottom-tab shell IS the app's main screen now — it
// mounts immediately on launch regardless of auth state (see each
// tab's own AccessGate for what a signed-out/wrong-role viewer sees in
// its place). Nothing here redirects the whole app to a login screen.
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.midnight },
        headerTintColor: colors.warmWhite,
        // Every tab's header gets the same bell + unread badge the web
        // navbar has (migration 026's notifications feed) — this is the
        // one persistent place in a tab-based shell that's always
        // visible, mirroring where the web navbar keeps it.
        headerRight: () => <NotificationBell />,
        tabBarActiveTintColor: colors.gold,
        tabBarInactiveTintColor: colors.inkFaint,
        tabBarStyle: { backgroundColor: colors.cardBg, borderTopColor: colors.border },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: "Dashboard", tabBarIcon: ({ color, size }) => <LayoutDashboard color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="invitations"
        options={{ title: "Invitations", tabBarIcon: ({ color, size }) => <Mail color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="events"
        options={{ title: "Events", tabBarIcon: ({ color, size }) => <CalendarCheck color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="inquiries"
        options={{ title: "Inquiries", tabBarIcon: ({ color, size }) => <MessageSquare color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="reviews"
        options={{ title: "Reviews", tabBarIcon: ({ color, size }) => <Star color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="community"
        options={{ title: "Community", tabBarIcon: ({ color, size }) => <Users color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: "Vendor Profile", tabBarIcon: ({ color, size }) => <Store color={color} size={size} /> }}
      />
    </Tabs>
  );
}
