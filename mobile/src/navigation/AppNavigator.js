import React from 'react';
import { ActivityIndicator, View, Text } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../theme/theme';

import LoginScreen from '../screens/LoginScreen';
import RegisterScreen from '../screens/RegisterScreen';
import AdminLoginScreen from '../screens/AdminLoginScreen';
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
import RescueMarketScreen from '../screens/RescueMarketScreen';
import ProfileScreen from '../screens/ProfileScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function MainTabs() {
  const { user } = useAuth();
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
            options={{ tabBarLabel: 'Admin Hub', tabBarIcon: () => <Text style={{ fontSize: 18 }}>🛡️</Text> }}
          />
          <Tab.Screen
            name="MarketTab"
            component={isFarmer ? MeetAndSellScreen : MarketScreen}
            options={{
              tabBarLabel: isFarmer ? 'Meet & Sell' : 'Market',
              tabBarIcon: () => <Text style={{ fontSize: 18 }}>{isFarmer ? '🤝' : '🛒'}</Text>,
            }}
          />
          <Tab.Screen
            name="AnalyticsTab"
            component={WasteAnalyticsScreen}
            options={{ tabBarLabel: 'Analytics', tabBarIcon: () => <Text style={{ fontSize: 18 }}>📊</Text> }}
          />
          <Tab.Screen
            name="FindBuyersTab"
            component={FindBuyersScreen}
            options={{ tabBarLabel: 'Buyers', tabBarIcon: () => <Text style={{ fontSize: 18 }}>🤝</Text> }}
          />
          <Tab.Screen
            name="ProfileTab"
            component={ProfileScreen}
            options={{ tabBarLabel: 'Profile', tabBarIcon: () => <Text style={{ fontSize: 18 }}>👤</Text> }}
          />
        </>
      ) : (
        <>
          <Tab.Screen
            name="HomeTab"
            component={HomeScreen}
            options={{ tabBarLabel: 'Home', tabBarIcon: () => <Text style={{ fontSize: 18 }}>🌾</Text> }}
          />
          <Tab.Screen
            name="MarketTab"
            component={isFarmer ? MeetAndSellScreen : MarketScreen}
            options={{
              tabBarLabel: isFarmer ? 'Meet & Sell' : 'Market',
              tabBarIcon: () => <Text style={{ fontSize: 18 }}>{isFarmer ? '🤝' : '🛒'}</Text>,
            }}
          />
          <Tab.Screen
            name="DashboardTab"
            component={isFarmer ? SellerDashboardScreen : BuyerDashboardScreen}
            options={{
              tabBarLabel: isFarmer ? 'Seller Hub' : 'Buyer Hub',
              tabBarIcon: () => <Text style={{ fontSize: 18 }}>{isFarmer ? '👨‍🌾' : '📦'}</Text>,
            }}
          />
          <Tab.Screen
            name={isFarmer ? 'FindBuyersTab' : 'AnalyticsTab'}
            component={isFarmer ? FindBuyersScreen : WasteAnalyticsScreen}
            options={{
              tabBarLabel: isFarmer ? 'Find Buyers' : 'Analytics',
              tabBarIcon: () => <Text style={{ fontSize: 18 }}>{isFarmer ? '🤝' : '📊'}</Text>,
            }}
          />
          <Tab.Screen
            name="ProfileTab"
            component={ProfileScreen}
            options={{ tabBarLabel: 'Profile', tabBarIcon: () => <Text style={{ fontSize: 18 }}>👤</Text> }}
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
            <Stack.Screen name="MeetFarmers" component={MeetFarmersScreen} options={{ title: 'Meet Farmers' }} />
            <Stack.Screen name="RescueMarket" component={RescueMarketScreen} options={{ title: 'Rescue Market' }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
