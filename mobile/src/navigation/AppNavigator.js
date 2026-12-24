import React from 'react';
import { ActivityIndicator, View, Text } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { COLORS } from '../theme/theme';

import LoginScreen from '../screens/LoginScreen';
import RegisterScreen from '../screens/RegisterScreen';
import AdminLoginScreen from '../screens/AdminLoginScreen';
import ForgotPasswordScreen from '../screens/ForgotPasswordScreen';
import HomeScreen from '../screens/HomeScreen';
import MarketScreen from '../screens/MarketScreen';
import ProductDetailScreen from '../screens/ProductDetailScreen';
import CheckoutScreen from '../screens/CheckoutScreen';
import BuyerDashboardScreen from '../screens/BuyerDashboardScreen';
import SellerDashboardScreen from '../screens/SellerDashboardScreen';
import AdminDashboardScreen from '../screens/AdminDashboardScreen';
import WasteAnalyticsScreen from '../screens/WasteAnalyticsScreen';
import FindBuyersScreen from '../screens/FindBuyersScreen';
import MandiRatesScreen from '../screens/MandiRatesScreen';
import DemandTrendsScreen from '../screens/DemandTrendsScreen';
import MeetAndSellScreen from '../screens/MeetAndSellScreen';
import PostRequirementScreen from '../screens/PostRequirementScreen';
import MeetFarmersScreen from '../screens/MeetFarmersScreen';
import BuyerRescheduleScreen from '../screens/BuyerRescheduleScreen';
import RescueMarketScreen from '../screens/RescueMarketScreen';
import RescueProductDetailScreen from '../screens/RescueProductDetailScreen';
import ProfileScreen from '../screens/ProfileScreen';
import EditProfileScreen from '../screens/EditProfileScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import AboutScreen from '../screens/AboutScreen';
import AiAssistantScreen from '../screens/AiAssistantScreen';
import VoiceAssistantScreen from '../screens/VoiceAssistantScreen';
import QualityGradingScreen from '../screens/QualityGradingScreen';
import WeatherAlertsScreen from '../screens/WeatherAlertsScreen';
import LiveMapScreen from '../screens/LiveMapScreen';
import TracePassportScreen from '../screens/TracePassportScreen';
import OrderTrackingScreen from '../screens/OrderTrackingScreen';
import InvoiceReceiptScreen from '../screens/InvoiceReceiptScreen';
import ChatScreen from '../screens/ChatScreen';
import SellerProfileScreen from '../screens/SellerProfileScreen';
import FarmerOffersScreen from '../screens/FarmerOffersScreen';
import RescueProductsManagerScreen from '../screens/RescueProductsManagerScreen';
import MeetingDetailScreen from '../screens/MeetingDetailScreen';
import NearbyBuyerScreen from '../screens/NearbyBuyerScreen';
import NearbySellerScreen from '../screens/NearbySellerScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function MainTabs() {
  const { user } = useAuth();
  const { tr } = useLanguage();
  const role = user?.role || 'buyer';
  const isAdmin = role === 'admin';
  const isFarmer = role === 'farmer';

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: isAdmin ? '#0f172a' : isFarmer ? COLORS.primary : COLORS.buyerBlue,
        tabBarInactiveTintColor: '#64748b',
        tabBarStyle: { height: 64, paddingBottom: 8, paddingTop: 6, borderTopColor: COLORS.border },
        tabBarLabelStyle: { fontSize: 10, fontWeight: '800' },
      }}
    >
      {isAdmin ? (
        <>
          <Tab.Screen
            name="AdminHubTab"
            component={AdminDashboardScreen}
            options={{ tabBarLabel: tr('Admin Hub', 'நிர்வாகம்'), tabBarIcon: () => <Text style={{ fontSize: 18 }}>🛡️</Text> }}
          />
          <Tab.Screen
            name="MarketTab"
            component={MarketScreen}
            options={{ tabBarLabel: tr('Market', 'சந்தை'), tabBarIcon: () => <Text style={{ fontSize: 18 }}>🛒</Text> }}
          />
          <Tab.Screen
            name="AnalyticsTab"
            component={WasteAnalyticsScreen}
            options={{ tabBarLabel: tr('Analytics', 'பகுப்பாய்வு'), tabBarIcon: () => <Text style={{ fontSize: 18 }}>📊</Text> }}
          />
          <Tab.Screen
            name="FindBuyersTab"
            component={FindBuyersScreen}
            options={{ tabBarLabel: tr('Buyers', 'வாங்குபவர்'), tabBarIcon: () => <Text style={{ fontSize: 18 }}>🤝</Text> }}
          />
          <Tab.Screen
            name="ProfileTab"
            component={ProfileScreen}
            options={{ tabBarLabel: tr('Profile', 'சுயவிவரம்'), tabBarIcon: () => <Text style={{ fontSize: 18 }}>👤</Text> }}
          />
        </>
      ) : (
        <>
          <Tab.Screen
            name="HomeTab"
            component={HomeScreen}
            options={{ tabBarLabel: tr('Home', 'முகப்பு'), tabBarIcon: () => <Text style={{ fontSize: 18 }}>🌾</Text> }}
          />
          <Tab.Screen
            name="MarketTab"
            component={isFarmer ? MeetAndSellScreen : MarketScreen}
            options={{
              tabBarLabel: isFarmer ? tr('Meet & Sell', 'நேரடி விற்பனை') : tr('Market', 'சந்தை'),
              tabBarIcon: () => <Text style={{ fontSize: 18 }}>{isFarmer ? '🤝' : '🛒'}</Text>,
            }}
          />
          <Tab.Screen
            name="DashboardTab"
            component={isFarmer ? SellerDashboardScreen : BuyerDashboardScreen}
            options={{
              tabBarLabel: isFarmer ? tr('Seller Hub', 'விவசாயி') : tr('Buyer Hub', 'வாங்குபவர்'),
              tabBarIcon: () => <Text style={{ fontSize: 18 }}>{isFarmer ? '👨‍🌾' : '📦'}</Text>,
            }}
          />
          <Tab.Screen
            name={isFarmer ? 'FindBuyersTab' : 'AnalyticsTab'}
            component={isFarmer ? FindBuyersScreen : WasteAnalyticsScreen}
            options={{
              tabBarLabel: isFarmer ? tr('Find Buyers', 'வாங்குபவர்கள்') : tr('Analytics', 'பகுப்பாய்வு'),
              tabBarIcon: () => <Text style={{ fontSize: 18 }}>{isFarmer ? '👥' : '📊'}</Text>,
            }}
          />
          <Tab.Screen
            name="ProfileTab"
            component={ProfileScreen}
            options={{ tabBarLabel: tr('Profile', 'சுயவிவரம்'), tabBarIcon: () => <Text style={{ fontSize: 18 }}>👤</Text> }}
          />
        </>
      )}
    </Tab.Navigator>
  );
}

export default function AppNavigator() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.bg }}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={{ marginTop: 12, color: COLORS.textMuted, fontWeight: '700' }}>Loading FarmFresh Rescue...</Text>
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: COLORS.primaryDeep },
          headerTintColor: '#fff',
          headerTitleStyle: { fontWeight: '800' },
        }}
      >
        {!user ? (
          <>
            <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
            <Stack.Screen name="Register" component={RegisterScreen} options={{ headerShown: false }} />
            <Stack.Screen name="AdminLogin" component={AdminLoginScreen} options={{ headerShown: false }} />
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} options={{ title: 'Account Recovery' }} />
          </>
        ) : (
          <>
            <Stack.Screen name="MainTabs" component={MainTabs} options={{ headerShown: false }} />
            <Stack.Screen name="ProductDetail" component={ProductDetailScreen} options={{ title: 'Produce Details' }} />
            <Stack.Screen name="Checkout" component={CheckoutScreen} options={{ title: 'Secure Checkout' }} />
            <Stack.Screen name="WasteAnalytics" component={WasteAnalyticsScreen} options={{ title: 'Waste Analytics' }} />
            <Stack.Screen name="FindBuyers" component={FindBuyersScreen} options={{ title: 'Find Nearby Buyers' }} />
            <Stack.Screen name="MandiRates" component={MandiRatesScreen} options={{ title: 'Tamil Nadu Mandi Rates' }} />
            <Stack.Screen name="DemandTrends" component={DemandTrendsScreen} options={{ title: 'AI Demand Trends' }} />
            <Stack.Screen name="MeetAndSell" component={MeetAndSellScreen} options={{ title: 'Meet & Sell Hub' }} />
            <Stack.Screen name="PostRequirement" component={PostRequirementScreen} options={{ title: '+ Post Requirement' }} />
            <Stack.Screen name="MeetFarmers" component={MeetFarmersScreen} options={{ title: 'Direct Meeting (All Products)' }} />
            <Stack.Screen name="BuyerReschedule" component={BuyerRescheduleScreen} options={{ title: 'Reschedule Meetings' }} />
            <Stack.Screen name="RescueMarket" component={RescueMarketScreen} options={{ title: 'Rescue Market' }} />
            <Stack.Screen name="RescueProductDetail" component={RescueProductDetailScreen} options={{ title: 'Rescue Product Details' }} />

            <Stack.Screen name="EditProfile" component={EditProfileScreen} options={{ title: 'Edit Profile & Security' }} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: 'Notifications Center' }} />
            <Stack.Screen name="About" component={AboutScreen} options={{ title: 'About FarmFresh Rescue' }} />
            <Stack.Screen name="AiAssistant" component={AiAssistantScreen} options={{ title: 'AI Rescue Assistant' }} />
            <Stack.Screen name="VoiceAssistant" component={VoiceAssistantScreen} options={{ title: 'Voice Assistant' }} />
            <Stack.Screen name="QualityGrading" component={QualityGradingScreen} options={{ title: 'AI Quality Grading' }} />
            <Stack.Screen name="WeatherAlerts" component={WeatherAlertsScreen} options={{ title: 'Agro-Weather Alerts' }} />
            <Stack.Screen name="LiveMap" component={LiveMapScreen} options={{ title: 'Tamil Nadu Harvest Map' }} />
            <Stack.Screen name="TracePassport" component={TracePassportScreen} options={{ title: 'Produce Trace Passport' }} />
            <Stack.Screen name="OrderTracking" component={OrderTrackingScreen} options={{ title: 'Order Tracking' }} />
            <Stack.Screen name="InvoiceReceipt" component={InvoiceReceiptScreen} options={{ title: 'Invoice / Receipt' }} />
            <Stack.Screen name="Chat" component={ChatScreen} options={{ title: 'Messages & Chat' }} />
            <Stack.Screen name="SellerProfile" component={SellerProfileScreen} options={{ title: 'Seller Storefront' }} />
            <Stack.Screen name="FarmerOffers" component={FarmerOffersScreen} options={{ title: 'Requirements & Offers' }} />
            <Stack.Screen name="RescueProductsManager" component={RescueProductsManagerScreen} options={{ title: 'My Rescue Products' }} />
            <Stack.Screen name="MeetingDetail" component={MeetingDetailScreen} options={{ title: 'Meeting & Direct Sale' }} />
            <Stack.Screen name="NearbyBuyer" component={NearbyBuyerScreen} options={{ title: 'Nearby Farmers & Products' }} />
            <Stack.Screen name="NearbySeller" component={NearbySellerScreen} options={{ title: 'Nearby Buyers & Products' }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
