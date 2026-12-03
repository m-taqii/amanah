import React, { createContext, useContext, useState, ReactNode, useEffect, useCallback } from 'react';
import * as SecureStore from 'expo-secure-store';
import { deleteDonation, getDonations, getMyDonations, updateDonationStatus } from '@/lib/api';

export type UserRole = 'donor' | 'volunteer';
export type RescueStage = 'claimed' | 'collected' | 'delivered';

export interface RescueItem {
  id: string;
  dbId?: number;
  title: string;
  subtitle: string;
  servings: number;
  category: string;
  pickupLocation: string;
  pickupDistance: string;
  vehicleReq: string;
  preparedTime: string;
  collectDeadline: string;
  collectByIso?: string;
  timeLeft: string;
  storageNotes: string;
  dietaryNotes: string;
  donorName: string;
  donorPhone: string;
  receiverName: string;
  receiverLocation: string;
  receiverContact: string;
  receiverPhone: string;
  receiverMaxCapacity: string;
  status: 'available' | 'claimed' | 'collected' | 'delivered' | 'expired';
  imageUri?: any;
}

interface AppContextType {
  role: UserRole;
  setRole: (role: UserRole) => void;
  toggleRole: () => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  rescues: RescueItem[];
  myDonations: RescueItem[];
  activeRescueId: string;
  activeRescueStage: RescueStage;
  isLoadingDonations: boolean;
  refreshDonations: () => Promise<void>;
  claimRescue: (id: string) => Promise<void>;
  deleteDonationItem: (id: string) => Promise<void>;
  confirmCollected: () => void;
  confirmDelivered: () => void;
  addDonation: (donation: Partial<RescueItem>) => void;
  userToken: string | null;
  currentUser: any | null;
  isLoading: boolean;
  login: (token: string, newRole?: UserRole, userData?: any) => Promise<void>;
  updateCurrentUser: (userData: any) => Promise<void>;
  logout: () => Promise<void>;
}

function formatTimeShort(dateInput?: string | Date): string {
  if (!dateInput) return 'Today';
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return 'Today';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDeadline(dateInput?: string | Date): { label: string; timeLeft: string; isPast: boolean } {
  if (!dateInput) {
    return { label: 'Today', timeLeft: 'Flexible pickup', isPast: false };
  }
  const deadline = new Date(dateInput);
  if (isNaN(deadline.getTime())) {
    return { label: 'Today', timeLeft: 'Flexible pickup', isPast: false };
  }

  const diffMs = deadline.getTime() - Date.now();
  const timeStr = deadline.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const isToday = deadline.toDateString() === new Date().toDateString();
  const dayLabel = isToday
    ? `Today, ${timeStr}`
    : `${deadline.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${timeStr}`;

  if (diffMs <= 0) {
    return { label: dayLabel, timeLeft: 'Expired', isPast: true };
  }

  const diffMins = Math.round(diffMs / 60000);
  const timeLeft =
    diffMins < 60
      ? `${diffMins} min left · by ${timeStr}`
      : `${Math.floor(diffMins / 60)}h ${diffMins % 60}m left · by ${timeStr}`;

  return { label: dayLabel, timeLeft, isPast: false };
}

function mapApiDonationToRescue(d: any): RescueItem {
  const { label, timeLeft, isPast } = formatDeadline(d.collectBy);
  const servings = Number(d.amount) || 0;
  const resolvedStatus: RescueItem['status'] =
    d.status === 'expired' || (d.status === 'available' && isPast)
      ? 'expired'
      : d.status === 'claimed'
      ? 'claimed'
      : 'available';

  return {
    id: `AM-${String(d.id).padStart(4, '0')}`,
    dbId: d.id,
    title: d.title || 'Surplus Food Donation',
    subtitle: `${d.donorName || 'Verified Donor'} · ${servings} servings`,
    servings,
    category: 'Cooked meals',
    pickupLocation: d.pickupLocation || d.donorAddress || 'Lahore, Pakistan',
    pickupDistance: 'Nearby',
    vehicleReq: servings >= 50 ? 'Car needed' : 'Bike or Car',
    preparedTime: formatTimeShort(d.createdAt),
    collectDeadline: label,
    collectByIso: d.collectBy ? new Date(d.collectBy).toISOString() : undefined,
    timeLeft,
    storageNotes: d.notes || 'Standard food-safe packaging.',
    dietaryNotes: d.notes || 'Freshly prepared surplus food.',
    donorName: d.donorName || 'Amanah Donor',
    donorPhone: d.donorPhone || '',
    receiverName: 'Rehmat Community Kitchen',
    receiverLocation: 'Lahore Distribution Partner',
    receiverContact: 'Coordinator Desk',
    receiverPhone: '',
    receiverMaxCapacity: `Capacity verified for ${servings} meals.`,
    status: resolvedStatus,
    imageUri: d.imageUrl ? { uri: d.imageUrl } : require('@/assets/images/biryani_trays.jpg'),
  };
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<UserRole>('donor');
  const [activeTab, setActiveTab] = useState<string>('home');
  const [rescues, setRescues] = useState<RescueItem[]>([]);
  const [myDonations, setMyDonations] = useState<RescueItem[]>([]);
  const [activeRescueId, setActiveRescueId] = useState<string>('');
  const [activeRescueStage, setActiveRescueStage] = useState<RescueStage>('claimed');
  const [userToken, setUserToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoadingDonations, setIsLoadingDonations] = useState<boolean>(false);

  const applyFetchedData = useCallback((allDonationsRaw: any[], myDonationsRaw: any[]) => {
    const mappedAll = Array.isArray(allDonationsRaw)
      ? allDonationsRaw.map(mapApiDonationToRescue)
      : [];
    const mappedMine = Array.isArray(myDonationsRaw)
      ? myDonationsRaw.map(mapApiDonationToRescue)
      : [];

    setRescues(mappedAll);
    setMyDonations(mappedMine);

    const primary =
      mappedAll.find((r) => r.status === 'claimed') || mappedMine[0] || mappedAll[0];
    setActiveRescueId(primary?.id || '');
  }, []);

  const refreshDonations = useCallback(async () => {
    setIsLoadingDonations(true);
    try {
      const [allRes, myRes] = await Promise.all([getDonations(), getMyDonations()]);
      applyFetchedData(allRes?.donations || [], myRes?.donations || []);
    } catch (error) {
      console.error('Error refreshing donations:', error);
    } finally {
      setIsLoadingDonations(false);
    }
  }, [applyFetchedData]);

  useEffect(() => {
    async function loadStoredAuth() {
      try {
        const [token, savedRole, savedUserData] = await Promise.all([
          SecureStore.getItemAsync('userToken'),
          SecureStore.getItemAsync('userRole'),
          SecureStore.getItemAsync('userData'),
        ]);

        if (token) {
          setUserToken(token);
        }
        if (savedRole === 'donor' || savedRole === 'volunteer') {
          setRoleState(savedRole);
          setActiveTab(savedRole === 'donor' ? 'home' : 'nearby');
        }
        if (savedUserData) {
          try {
            setCurrentUser(JSON.parse(savedUserData));
          } catch {
            // Ignore parse errors
          }
        }
      } catch (error) {
        console.error('Error loading stored auth session:', error);
      } finally {
        setIsLoading(false);
      }
    }
    loadStoredAuth();
  }, []);

  useEffect(() => {
    if (!userToken) return;
    let active = true;
    Promise.all([getDonations(), getMyDonations()])
      .then(([allRes, myRes]) => {
        if (!active) return;
        applyFetchedData(allRes?.donations || [], myRes?.donations || []);
      })
      .catch((error) => {
        console.error('Error loading donations:', error);
      });
    return () => {
      active = false;
    };
  }, [userToken, applyFetchedData]);

  const handleSetRole = (newRole: UserRole) => {
    setRoleState(newRole);
    setActiveTab(newRole === 'donor' ? 'home' : 'nearby');
    SecureStore.setItemAsync('userRole', newRole).catch(() => {});
  };

  const login = async (token: string, newRole?: UserRole, userData?: any) => {
    setUserToken(token);
    await SecureStore.setItemAsync('userToken', token);

    if (newRole) {
      setRoleState(newRole);
      setActiveTab(newRole === 'donor' ? 'home' : 'nearby');
      await SecureStore.setItemAsync('userRole', newRole);
    }
    if (userData) {
      setCurrentUser(userData);
      await SecureStore.setItemAsync('userData', JSON.stringify(userData));
    }
  };

  const updateCurrentUser = async (userData: any) => {
    if (!userData) return;
    setCurrentUser(userData);
    await SecureStore.setItemAsync('userData', JSON.stringify(userData));
  };

  const logout = async () => {
    setUserToken(null);
    setCurrentUser(null);
    setRescues([]);
    setMyDonations([]);
    setActiveRescueId('');
    await Promise.all([
      SecureStore.deleteItemAsync('userToken'),
      SecureStore.deleteItemAsync('userRole'),
      SecureStore.deleteItemAsync('userData'),
    ]);
  };

  const toggleRole = () => {
    setRoleState((prev) => {
      const nextRole = prev === 'donor' ? 'volunteer' : 'donor';
      setActiveTab(nextRole === 'donor' ? 'home' : 'nearby');
      SecureStore.setItemAsync('userRole', nextRole).catch(() => {});
      return nextRole;
    });
  };

  const claimRescue = async (id: string) => {
    const target = rescues.find((r) => r.id === id);
    if (target?.dbId) {
      await updateDonationStatus(target.dbId, 'claimed');
    }

    setRescues((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: 'claimed' } : r))
    );
    setMyDonations((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: 'claimed' } : r))
    );
    setActiveRescueId(id);
    setActiveRescueStage('claimed');
  };

  const deleteDonationItem = async (id: string) => {
    const target = myDonations.find((r) => r.id === id) || rescues.find((r) => r.id === id);
    if (target?.dbId) {
      await deleteDonation(target.dbId);
    }
    setRescues((prev) => prev.filter((r) => r.id !== id));
    setMyDonations((prev) => prev.filter((r) => r.id !== id));
    setActiveRescueId((prev) => (prev === id ? '' : prev));
  };

  const confirmCollected = () => {
    setActiveRescueStage('collected');
    setRescues((prev) =>
      prev.map((r) => (r.id === activeRescueId ? { ...r, status: 'collected' } : r))
    );
    setMyDonations((prev) =>
      prev.map((r) => (r.id === activeRescueId ? { ...r, status: 'collected' } : r))
    );
  };

  const confirmDelivered = () => {
    setActiveRescueStage('delivered');
    setRescues((prev) =>
      prev.map((r) => (r.id === activeRescueId ? { ...r, status: 'delivered' } : r))
    );
    setMyDonations((prev) =>
      prev.map((r) => (r.id === activeRescueId ? { ...r, status: 'delivered' } : r))
    );
  };

  const addDonation = (donation: Partial<RescueItem>) => {
    const newId = donation.id || `AM-0${Math.floor(130 + Math.random() * 800)}`;
    const newItem: RescueItem = {
      id: newId,
      dbId: donation.dbId,
      title: donation.title || 'Surplus Meal Portions',
      subtitle: `${donation.donorName || currentUser?.name || 'Donor'} · ${donation.servings || 0} servings`,
      servings: donation.servings || 0,
      category: donation.category || 'Cooked meals',
      pickupLocation: donation.pickupLocation || currentUser?.address || 'Lahore, Pakistan',
      pickupDistance: 'Nearby',
      vehicleReq: (donation.servings || 0) >= 50 ? 'Car needed' : 'Bike or Car',
      preparedTime: donation.preparedTime || 'Just now',
      collectDeadline: donation.collectDeadline || 'Today',
      timeLeft: donation.timeLeft || 'Active now',
      storageNotes: donation.storageNotes || 'Standard food-safe packaging.',
      dietaryNotes: donation.dietaryNotes || 'Freshly prepared surplus food.',
      donorName: donation.donorName || currentUser?.name || 'Amanah Donor',
      donorPhone: donation.donorPhone || currentUser?.phone || '',
      receiverName: 'Rehmat Community Kitchen',
      receiverLocation: 'Lahore Distribution Partner',
      receiverContact: 'Coordinator Desk',
      receiverPhone: '',
      receiverMaxCapacity: 'Capacity verified for community distribution.',
      status: 'available',
      imageUri: donation.imageUri || require('@/assets/images/biryani_trays.jpg'),
    };
    setRescues((prev) => [newItem, ...prev]);
    setMyDonations((prev) => [newItem, ...prev]);
    setActiveRescueId(newId);
  };

  return (
    <AppContext.Provider
      value={{
        role,
        setRole: handleSetRole,
        toggleRole,
        activeTab,
        setActiveTab,
        rescues,
        myDonations,
        activeRescueId,
        activeRescueStage,
        isLoadingDonations,
        refreshDonations,
        claimRescue,
        deleteDonationItem,
        confirmCollected,
        confirmDelivered,
        addDonation,
        userToken,
        currentUser,
        isLoading,
        login,
        updateCurrentUser,
        logout,
      }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
