import React, { createContext, useContext, useState, ReactNode, useEffect, useCallback } from 'react';
import * as SecureStore from 'expo-secure-store';
import { getDonations, updateDonationStatus } from '@/lib/api';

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
  activeRescueId: string;
  activeRescueStage: RescueStage;
  isLoadingDonations: boolean;
  refreshDonations: () => Promise<void>;
  claimRescue: (id: string) => Promise<void>;
  confirmCollected: () => void;
  confirmDelivered: () => void;
  addDonation: (donation: Partial<RescueItem>) => void;
  userToken: string | null;
  currentUser: any | null;
  isLoading: boolean;
  login: (token: string, newRole?: UserRole, userData?: any) => Promise<void>;
  logout: () => Promise<void>;
}

const defaultRescues: RescueItem[] = [
  {
    id: 'AM-0128',
    title: '120 untouched meal portions',
    subtitle: 'Barkat Catering · Wedding surplus',
    servings: 120,
    category: 'Cooked meals',
    pickupLocation: 'Barkat Catering, 24 Main Blvd, Gulberg III, Lahore',
    pickupDistance: '1.2 km',
    vehicleReq: 'Car needed · 6 insulated crates',
    preparedTime: 'Today, 17:30',
    collectDeadline: 'Today, 20:00',
    timeLeft: '75 min left · by 20:00',
    storageNotes: 'Hot-held in covered catering warmers. Contains dairy. Keep covered during transport.',
    dietaryNotes: 'Untouched, individually packed chicken biryani. Crates provided by the donor.',
    donorName: 'Ayesha Khan',
    donorPhone: '+92 300 1234567',
    receiverName: 'Rehmat Community Kitchen',
    receiverLocation: '12 C Block, Model Town · 3.8 km onward',
    receiverContact: 'Sana Ahmed',
    receiverPhone: '+92 321 9876543',
    receiverMaxCapacity: 'Capacity confirmed for 120 meals. Receiving until 21:00 today.',
    status: 'claimed',
    imageUri: require('@/assets/images/biryani_trays.jpg'),
  },
  {
    id: 'AM-0129',
    title: '40 bread & daal meals',
    subtitle: 'Jamia Mosque · 2.4 km',
    servings: 40,
    category: 'Cooked meals',
    pickupLocation: 'Jamia Mosque Hall, Ferozepur Rd, Lahore',
    pickupDistance: '2.4 km',
    vehicleReq: 'Bike or Car',
    preparedTime: 'Today, 18:00',
    collectDeadline: 'Today, 20:30',
    timeLeft: '105 min left · by 20:30',
    storageNotes: 'Warm naan and lentil curry in steel containers.',
    dietaryNotes: 'Fresh vegetarian meals, sealed.',
    donorName: 'Tariq Mehmood',
    donorPhone: '+92 333 4567890',
    receiverName: 'Edhi Home Gulberg',
    receiverLocation: 'Main Market, Gulberg II',
    receiverContact: 'Bilal Farooq',
    receiverPhone: '+92 302 7654321',
    receiverMaxCapacity: 'Capacity confirmed for 40 meals.',
    status: 'available',
    imageUri: require('@/assets/images/bread_daal.jpg'),
  },
];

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
    pickupLocation: d.donorAddress || 'Lahore, Pakistan',
    pickupDistance: 'Nearby',
    vehicleReq: servings >= 50 ? 'Car needed' : 'Bike or Car',
    preparedTime: formatTimeShort(d.createdAt),
    collectDeadline: label,
    timeLeft,
    storageNotes: d.notes || 'Standard food-safe packaging.',
    dietaryNotes: d.notes || 'Freshly prepared surplus food.',
    donorName: d.donorName || 'Amanah Donor',
    donorPhone: d.donorPhone || '+92 300 0000000',
    receiverName: 'Rehmat Community Kitchen',
    receiverLocation: 'Lahore Distribution Partner',
    receiverContact: 'Coordinator Desk',
    receiverPhone: '+92 321 9876543',
    receiverMaxCapacity: `Capacity verified for ${servings} meals.`,
    status: resolvedStatus,
    imageUri: d.imageUrl ? { uri: d.imageUrl } : require('@/assets/images/biryani_trays.jpg'),
  };
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<UserRole>('donor');
  const [activeTab, setActiveTab] = useState<string>('home');
  const [rescues, setRescues] = useState<RescueItem[]>(defaultRescues);
  const [activeRescueId, setActiveRescueId] = useState<string>('AM-0128');
  const [activeRescueStage, setActiveRescueStage] = useState<RescueStage>('claimed');
  const [userToken, setUserToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoadingDonations, setIsLoadingDonations] = useState<boolean>(false);

  const refreshDonations = useCallback(async () => {
    setIsLoadingDonations(true);
    try {
      const res = await getDonations();
      if (Array.isArray(res?.donations) && res.donations.length > 0) {
        const mapped = res.donations.map(mapApiDonationToRescue);
        setRescues(mapped);
        const firstClaimedOrAvailable =
          mapped.find((r: RescueItem) => r.status === 'claimed') || mapped[0];
        if (firstClaimedOrAvailable) {
          setActiveRescueId(firstClaimedOrAvailable.id);
        }
      }
    } catch (error) {
      console.error('Error refreshing donations:', error);
    } finally {
      setIsLoadingDonations(false);
    }
  }, []);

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
    getDonations()
      .then((res) => {
        if (!active) return;
        if (Array.isArray(res?.donations) && res.donations.length > 0) {
          const mapped = res.donations.map(mapApiDonationToRescue);
          setRescues(mapped);
          const firstClaimedOrAvailable =
            mapped.find((r: RescueItem) => r.status === 'claimed') || mapped[0];
          if (firstClaimedOrAvailable) {
            setActiveRescueId(firstClaimedOrAvailable.id);
          }
        }
      })
      .catch((error) => {
        console.error('Error loading donations:', error);
      });
    return () => {
      active = false;
    };
  }, [userToken]);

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

  const logout = async () => {
    setUserToken(null);
    setCurrentUser(null);
    setRescues(defaultRescues);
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
    setActiveRescueId(id);
    setActiveRescueStage('claimed');
  };

  const confirmCollected = () => {
    setActiveRescueStage('collected');
    setRescues((prev) =>
      prev.map((r) => (r.id === activeRescueId ? { ...r, status: 'collected' } : r))
    );
  };

  const confirmDelivered = () => {
    setActiveRescueStage('delivered');
    setRescues((prev) =>
      prev.map((r) => (r.id === activeRescueId ? { ...r, status: 'delivered' } : r))
    );
  };

  const addDonation = (donation: Partial<RescueItem>) => {
    const newId = donation.id || `AM-0${Math.floor(130 + Math.random() * 800)}`;
    const newItem: RescueItem = {
      id: newId,
      dbId: donation.dbId,
      title: donation.title || 'Surplus Meal Portions',
      subtitle: `${donation.donorName || currentUser?.name || 'Donor'} · ${donation.servings || 50} servings`,
      servings: donation.servings || 50,
      category: donation.category || 'Cooked meals',
      pickupLocation: donation.pickupLocation || currentUser?.address || 'Gulberg III, Lahore',
      pickupDistance: 'Nearby',
      vehicleReq: (donation.servings || 50) >= 50 ? 'Car needed' : 'Bike or Car',
      preparedTime: donation.preparedTime || 'Just now',
      collectDeadline: donation.collectDeadline || 'Today, 20:00',
      timeLeft: donation.timeLeft || 'Active now',
      storageNotes: donation.storageNotes || 'Hot-held in covered warmers.',
      dietaryNotes: donation.dietaryNotes || 'Untouched, packaged food.',
      donorName: donation.donorName || currentUser?.name || 'Amanah Donor',
      donorPhone: donation.donorPhone || currentUser?.phone || '+92 300 0000000',
      receiverName: 'Rehmat Community Kitchen',
      receiverLocation: '12 C Block, Model Town',
      receiverContact: 'Sana Ahmed',
      receiverPhone: '+92 321 9876543',
      receiverMaxCapacity: 'Capacity verified for community distribution.',
      status: 'available',
      imageUri: donation.imageUri || require('@/assets/images/biryani_trays.jpg'),
    };
    setRescues((prev) => [newItem, ...prev]);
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
        activeRescueId,
        activeRescueStage,
        isLoadingDonations,
        refreshDonations,
        claimRescue,
        confirmCollected,
        confirmDelivered,
        addDonation,
        userToken,
        currentUser,
        isLoading,
        login,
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
