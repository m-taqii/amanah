import React, { createContext, useContext, useState, ReactNode, useEffect, useCallback } from 'react';
import { Alert } from 'react-native';
import {
  deleteDonation,
  getDonations,
  getMe,
  getMyDonations,
  getStoredAuthItem,
  registerUnauthorizedHandler,
  removeStoredAuthItem,
  setApiAuthToken,
  setStoredAuthItem,
  submitPickupDecision,
  updateDonationStatus,
  updateVolunteerLocation,
  verifyDonationOtp,
} from '@/lib/api';
import { getCurrentCoords } from '@/lib/getLocation';
import { connectDonationNotifications } from '@/lib/notifications';

export type UserRole = 'donor' | 'volunteer';
export type RescueStage = 'claimed' | 'collected' | 'delivered' | 'rejected';

export interface RescueItem {
  id: string;
  dbId?: number;
  title: string;
  subtitle: string;
  servings: number;
  pickupLocation: string;
  lat?: number | null;
  lng?: number | null;
  postedTime: string;
  collectDeadline: string;
  collectByIso?: string;
  timeLeft: string;
  storageNotes: string;
  dietaryNotes: string;
  donorName: string;
  donorPhone: string;
  claimedBy?: number | null;
  claimerName?: string;
  claimerOrganization?: string;
  claimerPhone?: string;
  claimerAddress?: string;
  pickupOtp?: string | null;
  isOtpVerified?: boolean;
  rejectionReason?: string | null;
  rejectedAt?: string | null;
  status: 'available' | 'claimed' | 'collected' | 'delivered' | 'rejected' | 'expired';
  imageUri?: any;
}

interface AppContextType {
  role: UserRole;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  rescues: RescueItem[];
  myDonations: RescueItem[];
  activeRescueId: string;
  setActiveRescueId: (id: string) => void;
  activeRescueStage: RescueStage;
  isLoadingDonations: boolean;
  donationLoadError: string | null;
  isLoadingClaims: boolean;
  claimsLoadError: string | null;
  refreshDonations: () => Promise<void>;
  refreshDonationsWithLocation: () => Promise<void>;
  loadMyDonations: () => Promise<void>;
  refreshUserProfile: () => Promise<void>;
  claimRescue: (id: string) => Promise<void>;
  deleteDonationItem: (id: string) => Promise<void>;
  verifyPickupOtpForRescue: (id: string, otp: string) => Promise<void>;
  acceptRescuePickup: (id: string) => Promise<void>;
  rejectRescuePickup: (id: string, reason: string) => Promise<void>;
  confirmDelivered: () => Promise<void>;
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

/** Order rescues so active items with the earliest expiry deadline appear first, and finished/inactive items sink last. */
export function sortRescuesByExpiry(items: RescueItem[]): RescueItem[] {
  const rank = (status: RescueItem['status']) =>
    status === 'available'
      ? 0
      : status === 'claimed' || status === 'collected'
      ? 1
      : 2;

  return [...items].sort((a, b) => {
    const rankDiff = rank(a.status) - rank(b.status);
    if (rankDiff !== 0) return rankDiff;

    const aTime = a.collectByIso ? new Date(a.collectByIso).getTime() : Number.POSITIVE_INFINITY;
    const bTime = b.collectByIso ? new Date(b.collectByIso).getTime() : Number.POSITIVE_INFINITY;
    const safeA = Number.isFinite(aTime) ? aTime : Number.POSITIVE_INFINITY;
    const safeB = Number.isFinite(bTime) ? bTime : Number.POSITIVE_INFINITY;
    if (safeA !== safeB) {
      return rank(a.status) === 2 ? safeB - safeA : safeA - safeB;
    }

    return b.servings - a.servings;
  });
}

function mapApiDonationToRescue(d: any): RescueItem {
  const { label, timeLeft, isPast } = formatDeadline(d.collectBy);
  const servings = Number(d.amount) || 0;
  const resolvedStatus: RescueItem['status'] =
    d.status === 'rejected'
      ? 'rejected'
      : d.status === 'delivered'
      ? 'delivered'
      : d.status === 'collected'
      ? 'collected'
      : d.status === 'expired' || (d.status === 'available' && isPast)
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
    pickupLocation: d.pickupLocation || d.donorAddress || 'Address provided by donor',
    lat: typeof d.lat === 'number' ? d.lat : d.lat != null ? Number(d.lat) : null,
    lng: typeof d.lng === 'number' ? d.lng : d.lng != null ? Number(d.lng) : null,
    postedTime: formatTimeShort(d.createdAt),
    collectDeadline: label,
    collectByIso: d.collectBy ? new Date(d.collectBy).toISOString() : undefined,
    timeLeft,
    storageNotes: d.notes || 'Standard food-safe packaging.',
    dietaryNotes: d.notes || 'Freshly prepared surplus food.',
    donorName: d.donorName || 'Amanah Donor',
    donorPhone: d.donorPhone || '',
    claimedBy: d.claimedBy || null,
    claimerName: d.claimerName || undefined,
    claimerOrganization: d.claimerOrganization || undefined,
    claimerPhone: d.claimerPhone || undefined,
    claimerAddress: d.claimerAddress || undefined,
    pickupOtp: d.pickupOtp || null,
    isOtpVerified: Boolean(d.isOtpVerified || d.otpVerifiedAt),
    rejectionReason: d.rejectionReason || null,
    rejectedAt: d.rejectedAt || null,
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
  const [donationLoadError, setDonationLoadError] = useState<string | null>(null);
  const [isLoadingClaims, setIsLoadingClaims] = useState<boolean>(false);
  const [claimsLoadError, setClaimsLoadError] = useState<string | null>(null);

  const syncActiveSelection = useCallback(
    (mappedAll: RescueItem[], mappedMine: RescueItem[]) => {
      setActiveRescueId((prevId) => {
        const preserved =
          (prevId && mappedMine.find((r) => r.id === prevId)) ||
          (prevId && mappedAll.find((r) => r.id === prevId));
        const primary =
          preserved ||
          mappedMine.find((r) => r.status === 'claimed' || r.status === 'collected') ||
          mappedAll.find((r) => r.status === 'claimed' || r.status === 'collected') ||
          mappedMine[0] ||
          mappedAll[0];

        if (
          primary?.status === 'collected' ||
          primary?.status === 'delivered' ||
          primary?.status === 'rejected'
        ) {
          setActiveRescueStage(primary.status);
        } else {
          setActiveRescueStage('claimed');
        }
        return primary?.id || '';
      });
    },
    []
  );

  const loadMyDonations = useCallback(async () => {
    setIsLoadingClaims(true);
    setClaimsLoadError(null);
    try {
      const response = await getMyDonations();
      const claims = sortRescuesByExpiry(
        Array.isArray(response?.donations)
          ? response.donations.map(mapApiDonationToRescue)
          : []
      );
      setMyDonations(claims);
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        error?.message ||
        'Could not load your claims.';
      setClaimsLoadError(message);
      console.error('Error loading volunteer claims:', error);
    } finally {
      setIsLoadingClaims(false);
    }
  }, []);

  const loadDonations = useCallback(
    async (
      updateVolunteerLocationFirst: boolean,
      ignoreLocationPromptError = false,
      isStillActive: () => boolean = () => true
    ) => {
      setIsLoadingDonations(true);
      try {
        if (role === 'volunteer' && updateVolunteerLocationFirst) {
          try {
            const coords = await getCurrentCoords();
            await updateVolunteerLocation(coords.lat, coords.lng);
          } catch (locError) {
            if (!ignoreLocationPromptError) {
              throw locError;
            }
            console.warn('Could not record volunteer location:', locError);
          }
        }

        const [allResult, myResult] = await Promise.allSettled([
          getDonations(),
          getMyDonations(),
        ]);

        if (!isStillActive()) return;

        const mappedAll =
          allResult.status === 'fulfilled'
            ? sortRescuesByExpiry(
                Array.isArray(allResult.value?.donations)
                  ? allResult.value.donations.map(mapApiDonationToRescue)
                  : []
              )
            : null;
        const mappedMine =
          myResult.status === 'fulfilled'
            ? sortRescuesByExpiry(
                Array.isArray(myResult.value?.donations)
                  ? myResult.value.donations.map(mapApiDonationToRescue)
                  : []
              )
            : null;

        if (mappedAll !== null && mappedMine !== null) {
          setDonationLoadError(null);
          setClaimsLoadError(null);
          setRescues(mappedAll);
          setMyDonations(mappedMine);
          syncActiveSelection(mappedAll, mappedMine);
          return;
        }

        if (mappedAll !== null) {
          setDonationLoadError(null);
          setRescues(mappedAll);
        } else if (allResult.status === 'rejected') {
          const error: any = allResult.reason;
          const msg =
            error?.response?.data?.message ||
            error?.message ||
            'Could not load donations from server.';
          setDonationLoadError(msg);
          console.error('Error refreshing donations:', error);
        }

        if (mappedMine !== null) {
          setClaimsLoadError(null);
          setMyDonations(mappedMine);
          syncActiveSelection([], mappedMine);
        } else if (myResult.status === 'rejected') {
          const error: any = myResult.reason;
          const msg =
            error?.response?.data?.message ||
            error?.message ||
            'Could not load your donations.';
          setClaimsLoadError(msg);
          if (role === 'donor') {
            setDonationLoadError((prev) => prev || msg);
          }
        }
      } catch (error: any) {
        if (!isStillActive()) return;
        const msg =
          error?.response?.data?.message ||
          error?.message ||
          'Could not load donations from server.';
        setDonationLoadError(msg);
        console.error('Error refreshing donations:', error);
      } finally {
        if (isStillActive()) {
          setIsLoadingDonations(false);
        }
      }
    },
    [role, syncActiveSelection]
  );

  const refreshDonations = useCallback(() => loadDonations(false), [loadDonations]);
  const refreshDonationsWithLocation = useCallback(
    () => loadDonations(true),
    [loadDonations]
  );

  const logout = useCallback(async () => {
    setApiAuthToken(null);
    setUserToken(null);
    setCurrentUser(null);
    setRescues([]);
    setMyDonations([]);
    setActiveRescueId('');
    setDonationLoadError(null);
    setClaimsLoadError(null);
    await Promise.all([
      removeStoredAuthItem('userToken'),
      removeStoredAuthItem('userRole'),
      removeStoredAuthItem('userData'),
    ]);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      logout().catch(() => {});
      Alert.alert('Session Expired', 'Your login session expired. Please sign in again.');
    });
    return () => registerUnauthorizedHandler(null);
  }, [logout]);

  useEffect(() => {
    async function loadStoredAuth() {
      try {
        const [token, savedRole, savedUserData] = await Promise.all([
          getStoredAuthItem('userToken'),
          getStoredAuthItem('userRole'),
          getStoredAuthItem('userData'),
        ]);

        if (token) {
          setApiAuthToken(token);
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

    void Promise.resolve().then(() => {
      if (!active) return;
      return loadDonations(role === 'volunteer', true, () => active);
    });

    return () => {
      active = false;
    };
  }, [userToken, role, loadDonations]);

  useEffect(() => {
    if (!userToken) return;

    const handleSync = () => {
      void refreshDonations();
    };

    return connectDonationNotifications(userToken, {
      onConnect: handleSync,
      onDonationNew: handleSync,
      onDonationUpdated: handleSync,
      onDonationDeleted: ({ donationId }) => {
        const deletedFormattedId = `AM-${String(donationId).padStart(4, '0')}`;
        setRescues((prev) => prev.filter((r) => r.id !== deletedFormattedId));
        setMyDonations((prev) => prev.filter((r) => r.id !== deletedFormattedId));
        setActiveRescueId((prev) => (prev === deletedFormattedId ? '' : prev));
        void refreshDonations();
      },
    });
  }, [userToken, refreshDonations]);

  const login = async (token: string, newRole?: UserRole, userData?: any) => {
    setApiAuthToken(token);
    await setStoredAuthItem('userToken', token);

    if (newRole) {
      setRoleState(newRole);
      setActiveTab(newRole === 'donor' ? 'home' : 'nearby');
      await setStoredAuthItem('userRole', newRole);
    }
    if (userData) {
      setCurrentUser(userData);
      await setStoredAuthItem('userData', JSON.stringify(userData));
    }
    setUserToken(token);
  };

  const updateCurrentUser = async (userData: any) => {
    if (!userData) return;
    setCurrentUser(userData);
    await setStoredAuthItem('userData', JSON.stringify(userData));
  };

  const refreshUserProfile = useCallback(async () => {
    try {
      const res = await getMe(role);
      if (res?.user) {
        setCurrentUser(res.user);
        await setStoredAuthItem('userData', JSON.stringify(res.user));
      }
    } catch (error) {
      console.error('Error refreshing user profile:', error);
    }
  }, [role]);

  const claimRescue = async (id: string) => {
    const target = rescues.find((r) => r.id === id);
    if (target?.dbId) {
      await updateDonationStatus(target.dbId, 'claimed');
    }

    const claimUpdate: Partial<RescueItem> = {
      status: 'claimed',
      claimedBy: currentUser?.id || null,
      claimerName: currentUser?.name,
      claimerOrganization: currentUser?.organizationName || currentUser?.name,
      claimerPhone: currentUser?.phone,
      claimerAddress: currentUser?.address,
      isOtpVerified: false,
      rejectionReason: null,
      rejectedAt: null,
    };

    setRescues((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...claimUpdate } : r))
    );
    if (target) {
      const updatedTarget: RescueItem = { ...target, ...claimUpdate };
      setMyDonations((prev) => [updatedTarget, ...prev.filter((r) => r.id !== id)]);
    }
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

  const patchRescueLocally = (id: string, patch: Partial<RescueItem>) => {
    setRescues((prev) =>
      sortRescuesByExpiry(prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
    );
    setMyDonations((prev) =>
      sortRescuesByExpiry(prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
    );
  };

  const verifyPickupOtpForRescue = async (id: string, otp: string) => {
    const target = myDonations.find((r) => r.id === id) || rescues.find((r) => r.id === id);
    if (target?.dbId) {
      await verifyDonationOtp(target.dbId, otp);
    }
    patchRescueLocally(id, { isOtpVerified: true });
  };

  const acceptRescuePickup = async (id: string) => {
    const target = myDonations.find((r) => r.id === id) || rescues.find((r) => r.id === id);
    if (target?.dbId) {
      await submitPickupDecision(target.dbId, 'accept');
    }
    setActiveRescueStage('collected');
    patchRescueLocally(id, { status: 'collected', isOtpVerified: true });
  };

  const rejectRescuePickup = async (id: string, reason: string) => {
    const target = myDonations.find((r) => r.id === id) || rescues.find((r) => r.id === id);
    if (target?.dbId) {
      await submitPickupDecision(target.dbId, 'reject', reason);
    }
    setActiveRescueStage('rejected');
    patchRescueLocally(id, {
      status: 'rejected',
      isOtpVerified: true,
      rejectionReason: reason,
      rejectedAt: new Date().toISOString(),
    });
  };

  const confirmDelivered = async () => {
    const target =
      myDonations.find((r) => r.id === activeRescueId) ||
      rescues.find((r) => r.id === activeRescueId);
    if (target?.dbId) {
      await updateDonationStatus(target.dbId, 'delivered');
    }
    setActiveRescueStage('delivered');
    if (activeRescueId) {
      patchRescueLocally(activeRescueId, { status: 'delivered' });
    }
  };

  const addDonation = (donation: Partial<RescueItem>) => {
    const newId = donation.id || `AM-0${Math.floor(130 + Math.random() * 800)}`;
    const newItem: RescueItem = {
      id: newId,
      dbId: donation.dbId,
      title: donation.title || 'Surplus Meal Portions',
      subtitle: `${donation.donorName || currentUser?.name || 'Donor'} · ${donation.servings || 0} servings`,
      servings: donation.servings || 0,
      pickupLocation: donation.pickupLocation || currentUser?.address || 'Address provided by donor',
      postedTime: donation.postedTime || 'Just now',
      collectDeadline: donation.collectDeadline || 'Today',
      collectByIso: donation.collectByIso,
      timeLeft: donation.timeLeft || 'Active now',
      storageNotes: donation.storageNotes || 'Standard food-safe packaging.',
      dietaryNotes: donation.dietaryNotes || 'Freshly prepared surplus food.',
      donorName: donation.donorName || currentUser?.name || 'Amanah Donor',
      donorPhone: donation.donorPhone || currentUser?.phone || '',
      status: 'available',
      imageUri: donation.imageUri || require('@/assets/images/biryani_trays.jpg'),
    };
    setRescues((prev) => sortRescuesByExpiry([newItem, ...prev]));
    setMyDonations((prev) => sortRescuesByExpiry([newItem, ...prev]));
    setActiveRescueId(newId);
  };

  return (
    <AppContext.Provider
      value={{
        role,
        activeTab,
        setActiveTab,
        rescues,
        myDonations,
        activeRescueId,
        setActiveRescueId,
        activeRescueStage,
        isLoadingDonations,
        donationLoadError,
        isLoadingClaims,
        claimsLoadError,
        refreshDonations,
        refreshDonationsWithLocation,
        loadMyDonations,
        refreshUserProfile,
        claimRescue,
        deleteDonationItem,
        verifyPickupOtpForRescue,
        acceptRescuePickup,
        rejectRescuePickup,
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
