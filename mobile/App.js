import React, { useState } from 'react';
import { TouchableOpacity, Text, View, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/context/AuthContext';
import AppNavigator from './src/navigation/AppNavigator';
import FullWebsiteAppScreen from './src/screens/FullWebsiteAppScreen';
import { COLORS } from './src/theme/theme';

export default function App() {
  // Default: Full-Website App Mode (100% of all 45+ Buyer, Farmer/Seller & Admin web pages)
  // Users can also toggle into Pure Native React Native UI Mode anytime from the menu.
  const [mode, setMode] = useState('fullweb'); // 'fullweb' | 'native'

  return (
    <SafeAreaProvider>
      <StatusBar style="light" backgroundColor="#14532d" />
      {mode === 'fullweb' ? (
        <FullWebsiteAppScreen onSwitchToNative={() => setMode('native')} />
      ) : (
        <AuthProvider>
          <View style={{ flex: 1 }}>
            <AppNavigator />
            <TouchableOpacity
              style={styles.switchBackPill}
              onPress={() => setMode('fullweb')}
              activeOpacity={0.85}
            >
              <Text style={styles.switchBackText}>🌐 Full Web App</Text>
            </TouchableOpacity>
          </View>
        </AuthProvider>
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  switchBackPill: {
    position: 'absolute',
    right: 12,
    bottom: 72,
    backgroundColor: COLORS.primaryDeep,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    elevation: 5,
  },
  switchBackText: { color: '#fff', fontSize: 11, fontWeight: '800' },
});
