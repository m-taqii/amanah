import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { AmanahColors, Radius } from '@/constants/theme';
import { RescueItem, useApp } from '@/context/AppContext';

type ClaimFilter = 'active' | 'delivered' | 'rejected';

interface ClaimsScreenProps {
  onSelectClaim: (claim: RescueItem) => void;
}

const FILTERS: { key: ClaimFilter; label: string }[] = [
  { key: 'active', label: 'Active' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'rejected', label: 'Rejected' },
];

function getStatusLabel(status: RescueItem['status']): string {
  if (status === 'collected') return 'Collected';
  if (status === 'delivered') return 'Delivered';
  if (status === 'rejected') return 'Rejected';
  return 'Claimed';
}

export function ClaimsScreen({ onSelectClaim }: ClaimsScreenProps) {
  const {
    myDonations,
    loadMyDonations,
    isLoadingClaims,
    claimsLoadError,
  } = useApp();
  const [filter, setFilter] = useState<ClaimFilter>('active');

  useEffect(() => {
    void loadMyDonations();
  }, [loadMyDonations]);

  const counts = useMemo(
    () => ({
      active: myDonations.filter(
        (claim) => claim.status === 'claimed' || claim.status === 'collected'
      ).length,
      delivered: myDonations.filter((claim) => claim.status === 'delivered').length,
      rejected: myDonations.filter((claim) => claim.status === 'rejected').length,
    }),
    [myDonations]
  );

  const visibleClaims = myDonations.filter((claim) => {
    if (filter === 'active') {
      return claim.status === 'claimed' || claim.status === 'collected';
    }
    return claim.status === filter;
  });

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>YOUR RESCUES</Text>
        <Text style={styles.title}>Claims</Text>
        <Text style={styles.subtitle}>Track pickups and delivery progress.</Text>
      </View>

      <View style={styles.filters}>
        {FILTERS.map((item) => {
          const selected = filter === item.key;
          return (
            <TouchableOpacity
              key={item.key}
              activeOpacity={0.8}
              onPress={() => setFilter(item.key)}
              style={[styles.filterButton, selected && styles.filterButtonSelected]}>
              <Text style={[styles.filterLabel, selected && styles.filterLabelSelected]}>
                {item.label}
              </Text>
              <Text style={[styles.filterCount, selected && styles.filterLabelSelected]}>
                {counts[item.key]}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {isLoadingClaims ? (
        <View style={styles.stateCard}>
          <ActivityIndicator size="small" color={AmanahColors.primary} />
          <Text style={styles.stateText}>Loading your claims…</Text>
        </View>
      ) : claimsLoadError ? (
        <View style={styles.stateCard}>
          <Ionicons name="alert-circle-outline" size={24} color={AmanahColors.amber} />
          <Text style={styles.emptyTitle}>Couldn’t load your claims</Text>
          <Text style={styles.stateText}>{claimsLoadError}</Text>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => void loadMyDonations()}
            style={styles.retryButton}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : visibleClaims.length === 0 ? (
        <View style={styles.stateCard}>
          <Ionicons
            name={filter === 'rejected' ? 'checkmark-circle-outline' : 'cube-outline'}
            size={26}
            color={AmanahColors.textMuted}
          />
          <Text style={styles.emptyTitle}>
            {filter === 'active'
              ? 'No active claims'
              : filter === 'delivered'
              ? 'No delivered claims yet'
              : 'No rejected claims'}
          </Text>
          <Text style={styles.stateText}>
            {filter === 'active'
              ? 'Claim a nearby donation to see it here.'
              : filter === 'delivered'
              ? 'Delivered donations will appear here.'
              : 'Rejected donations are kept separate here.'}
          </Text>
        </View>
      ) : (
        visibleClaims.map((claim) => (
          <TouchableOpacity
            key={claim.id}
            activeOpacity={0.85}
            onPress={() => onSelectClaim(claim)}
            style={styles.claimCard}>
            <Image
              source={claim.imageUri || require('@/assets/images/biryani_trays.jpg')}
              style={styles.claimImage}
              resizeMode="cover"
            />
            <View style={styles.claimBody}>
              <View style={styles.claimTopRow}>
                <View
                  style={[
                    styles.statusPill,
                    filter === 'delivered'
                      ? styles.deliveredPill
                      : filter === 'rejected'
                      ? styles.rejectedPill
                      : styles.activePill,
                  ]}>
                  <Text
                    style={[
                      styles.statusText,
                      filter === 'delivered'
                        ? styles.deliveredText
                        : filter === 'rejected'
                        ? styles.rejectedText
                        : styles.activeText,
                    ]}>
                    {getStatusLabel(claim.status)}
                  </Text>
                </View>
                <Text style={styles.claimId}>{claim.id}</Text>
              </View>

              <Text numberOfLines={1} style={styles.claimTitle}>
                {claim.title}
              </Text>
              <Text numberOfLines={1} style={styles.claimSubtitle}>
                {claim.servings} portions · {claim.donorName}
              </Text>

              <View style={styles.locationRow}>
                <Ionicons
                  name="location-outline"
                  size={14}
                  color={AmanahColors.textSecondary}
                />
                <Text numberOfLines={1} style={styles.locationText}>
                  {claim.pickupLocation}
                </Text>
              </View>

              <View style={styles.cardFooter}>
                <View style={styles.detailsHint}>
                  <MaterialCommunityIcons
                    name="text-box-outline"
                    size={15}
                    color={AmanahColors.primary}
                  />
                  <Text style={styles.detailsText}>View details & pickup steps</Text>
                </View>
                <Ionicons name="chevron-forward" size={17} color={AmanahColors.primary} />
              </View>
            </View>
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: AmanahColors.background,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 28,
  },
  header: {
    marginBottom: 18,
  },
  eyebrow: {
    color: AmanahColors.primary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  title: {
    color: AmanahColors.text,
    fontSize: 28,
    fontWeight: '800',
    marginTop: 3,
  },
  subtitle: {
    color: AmanahColors.textSecondary,
    fontSize: 13,
    marginTop: 4,
  },
  filters: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  filterButton: {
    flex: 1,
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    backgroundColor: AmanahColors.card,
  },
  filterButtonSelected: {
    borderColor: AmanahColors.primary,
    backgroundColor: AmanahColors.primaryLight,
  },
  filterLabel: {
    color: AmanahColors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  filterLabelSelected: {
    color: AmanahColors.primary,
  },
  filterCount: {
    color: AmanahColors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  stateCard: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    backgroundColor: AmanahColors.card,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    borderRadius: Radius.xl,
    padding: 24,
    minHeight: 175,
  },
  emptyTitle: {
    color: AmanahColors.text,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  stateText: {
    color: AmanahColors.textSecondary,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  retryButton: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: Radius.full,
    backgroundColor: AmanahColors.primary,
    marginTop: 4,
  },
  retryText: {
    color: AmanahColors.textInverse,
    fontSize: 12,
    fontWeight: '700',
  },
  claimCard: {
    flexDirection: 'row',
    overflow: 'hidden',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    borderRadius: Radius.xl,
    backgroundColor: AmanahColors.card,
  },
  claimImage: {
    width: 96,
    minHeight: 150,
    backgroundColor: AmanahColors.cardSubtle,
  },
  claimBody: {
    flex: 1,
    padding: 12,
  },
  claimTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  activePill: {
    backgroundColor: AmanahColors.primaryLight,
  },
  deliveredPill: {
    backgroundColor: AmanahColors.successLight,
  },
  rejectedPill: {
    backgroundColor: '#FEE2E2',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '800',
  },
  activeText: {
    color: AmanahColors.primary,
  },
  deliveredText: {
    color: AmanahColors.success,
  },
  rejectedText: {
    color: '#B91C1C',
  },
  claimId: {
    color: AmanahColors.textMuted,
    fontSize: 10,
    fontWeight: '600',
  },
  claimTitle: {
    color: AmanahColors.text,
    fontSize: 14,
    fontWeight: '800',
  },
  claimSubtitle: {
    color: AmanahColors.textSecondary,
    fontSize: 11,
    marginTop: 3,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
  },
  locationText: {
    flex: 1,
    color: AmanahColors.textSecondary,
    fontSize: 10.5,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: AmanahColors.cardBorder,
    paddingTop: 8,
    marginTop: 9,
  },
  detailsHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  detailsText: {
    color: AmanahColors.primary,
    fontSize: 10.5,
    fontWeight: '700',
  },
});
