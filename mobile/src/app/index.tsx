import React, { useState } from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AmanahColors } from '@/constants/theme';
import { useApp, RescueItem } from '@/context/AppContext';
import { AmanahHeader } from '@/components/AmanahHeader';
import { BottomNavBar } from '@/components/BottomNavBar';

import { DonorHomeScreen } from '@/components/screens/DonorHomeScreen';
import { ShareSurplusScreen } from '@/components/screens/ShareSurplusScreen';
import { NearbyRescuesScreen } from '@/components/screens/NearbyRescuesScreen';
import { ClaimsScreen } from '@/components/screens/ClaimsScreen';
import { RescueDetailsScreen } from '@/components/screens/RescueDetailsScreen';
import { ActiveRescueScreen } from '@/components/screens/ActiveRescueScreen';
import { ImpactScreen } from '@/components/screens/ImpactScreen';
import { ProfileScreen } from '@/components/screens/ProfileScreen';
import { DonationsListScreen } from '@/components/screens/DonationsListScreen';
import { LoginScreen } from '@/components/screens/LoginScreen';
import { RegisterScreen } from '@/components/screens/RegisterScreen';

export default function AppMainScreen() {
  const { role, activeTab, setActiveTab, setActiveRescueId, userToken, isLoading } = useApp();

  // Auth screen toggle (login vs register)
  const [authScreen, setAuthScreen] = useState<'login' | 'register'>('login');

  // Sub-navigation state within tabs
  const [donorSubScreen, setDonorSubScreen] = useState<
    'share' | 'edit' | 'details' | 'activeRescue' | null
  >(null);
  const [volunteerSubScreen, setVolunteerSubScreen] = useState<'details' | 'activeRescue' | null>(null);
  const [selectedRescue, setSelectedRescue] = useState<RescueItem | null>(null);

  // Determine back navigation configuration
  let backTitle: string | undefined;
  let onBack: (() => void) | undefined;

  if (isLoading) {
    return (
      <View style={styles.container}>
        <Text>Loading...</Text>
      </View>
    );
  } else if (!userToken) {
    if (authScreen === 'register') {
      return <RegisterScreen onNavigateToLogin={() => setAuthScreen('login')} />;
    }
    return <LoginScreen onNavigateToRegister={() => setAuthScreen('register')} />;
  }

  if (role === 'donor') {
    if (donorSubScreen === 'share') {
      backTitle = 'Home';
      onBack = () => setDonorSubScreen(null);
    } else if (donorSubScreen === 'edit') {
      backTitle = 'Details';
      onBack = () => setDonorSubScreen('details');
    } else if (donorSubScreen === 'details') {
      backTitle = 'My donations';
      onBack = () => setDonorSubScreen(null);
    } else if (donorSubScreen === 'activeRescue') {
      backTitle = 'Home';
      onBack = () => setDonorSubScreen(null);
    }
  } else {
    if (volunteerSubScreen === 'details') {
      backTitle = 'Available surplus';
      onBack = () => setVolunteerSubScreen(null);
    } else if (volunteerSubScreen === 'activeRescue') {
      backTitle = 'Claims';
      onBack = () => setVolunteerSubScreen(null);
    }
  }

  // Handle switching tabs
  const handleTabChange = (tab: string) => {
    setDonorSubScreen(null);
    setVolunteerSubScreen(null);
    setActiveTab(tab);
  };

  // Render appropriate screen
  const renderScreen = () => {
    if (role === 'donor') {
      if (donorSubScreen === 'share') {
        return (
          <ShareSurplusScreen
            onBack={() => setDonorSubScreen(null)}
            onSubmitSuccess={() => setDonorSubScreen('activeRescue')}
          />
        );
      }
      if (donorSubScreen === 'edit' && selectedRescue) {
        return (
          <ShareSurplusScreen
            editingDonation={selectedRescue}
            onBack={() => setDonorSubScreen('details')}
            onSubmitSuccess={() => {
              setSelectedRescue(null);
              setDonorSubScreen(null);
            }}
          />
        );
      }
      if (donorSubScreen === 'details' && selectedRescue) {
        return (
          <RescueDetailsScreen
            rescue={selectedRescue}
            onBack={() => setDonorSubScreen(null)}
            onClaimSuccess={() => setDonorSubScreen('activeRescue')}
            onEdit={(rescue) => {
              setSelectedRescue(rescue);
              setDonorSubScreen('edit');
            }}
            onDeleted={() => {
              setSelectedRescue(null);
              setDonorSubScreen(null);
            }}
          />
        );
      }
      if (donorSubScreen === 'activeRescue') {
        return <ActiveRescueScreen onBack={() => setDonorSubScreen(null)} />;
      }
      if (activeTab === 'donations') {
        return (
          <DonationsListScreen
            onOpenDonate={() => setDonorSubScreen('share')}
            onSelectRescue={(rescue) => {
              setSelectedRescue(rescue);
              setActiveRescueId(rescue.id);
              setDonorSubScreen('details');
            }}
          />
        );
      }
      if (activeTab === 'impact') {
        return <ImpactScreen />;
      }
      if (activeTab === 'profile') {
        return <ProfileScreen />;
      }
      // Default: Donor Home Screen (Screen 1)
      return (
        <DonorHomeScreen
          onOpenDonate={() => setDonorSubScreen('share')}
          onTrackDonation={() => setDonorSubScreen('activeRescue')}
        />
      );
    }

    // Volunteer Mode
    if (volunteerSubScreen === 'details' && selectedRescue) {
      return (
        <RescueDetailsScreen
          rescue={selectedRescue}
          onBack={() => setVolunteerSubScreen(null)}
          onClaimSuccess={() => setVolunteerSubScreen('activeRescue')}
        />
      );
    }
    if (volunteerSubScreen === 'activeRescue') {
      return <ActiveRescueScreen onBack={() => setVolunteerSubScreen(null)} />;
    }
    if (activeTab === 'rescues') {
      return (
        <ClaimsScreen
          onSelectClaim={(claim) => {
            setActiveRescueId(claim.id);
            setVolunteerSubScreen('activeRescue');
          }}
        />
      );
    }
    if (activeTab === 'impact') {
      return <ImpactScreen />;
    }
    if (activeTab === 'profile') {
      return <ProfileScreen />;
    }

    // Default: Nearby Rescues Screen (Screen 3)
    return (
      <NearbyRescuesScreen
        onSelectRescue={(rescue) => {
          setSelectedRescue(rescue);
          setActiveRescueId(rescue.id);
          setVolunteerSubScreen('details');
        }}
      />
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.container}>
        <AmanahHeader backTitle={backTitle} onBack={onBack} />
        <View style={styles.screenContainer}>{renderScreen()}</View>
        <BottomNavBar currentTab={activeTab} onSelectTab={handleTabChange} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: AmanahColors.background,
  },
  container: {
    flex: 1,
    backgroundColor: AmanahColors.background,
  },
  screenContainer: {
    flex: 1,
  },
});
