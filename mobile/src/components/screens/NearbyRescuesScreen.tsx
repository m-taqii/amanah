import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { Ionicons, Feather } from '@expo/vector-icons';
import { AmanahColors, Radius } from '@/constants/theme';
import { useApp, RescueItem, sortRescuesByExpiry } from '@/context/AppContext';

const SOON_WINDOW_MS = 2 * 60 * 60 * 1000;

function isExpiringSoon(rescue: RescueItem): boolean {
  if (!rescue.collectByIso) return false;
  const deadline = new Date(rescue.collectByIso).getTime();
  if (!Number.isFinite(deadline)) return false;
  const remaining = deadline - Date.now();
  return remaining > 0 && remaining <= SOON_WINDOW_MS;
}

interface NearbyRescuesScreenProps {
  onSelectRescue: (rescue: RescueItem) => void;
}

export function NearbyRescuesScreen({ onSelectRescue }: NearbyRescuesScreenProps) {
  const { rescues, currentUser, role, refreshUserProfile } = useApp();
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'soon'>('all');

  const orgLabel = currentUser?.organizationName || currentUser?.name || 'your organization';
  const isUnverifiedVolunteer = role === 'volunteer' && !currentUser?.isVerified;
  const sortedAvailable = sortRescuesByExpiry(
    rescues.filter((r) => r.status === 'available')
  );
  const activeRescues =
    selectedFilter === 'soon'
      ? sortedAvailable.filter(isExpiringSoon)
      : sortedAvailable;
  const mainRescue = activeRescues[0];
  const additionalRescues = activeRescues.slice(1);
  const expiredRescues = rescues.filter((r) => r.status === 'expired');

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      showsVerticalScrollIndicator={false}>
      {/* Hero Headline */}
      <View style={styles.headerSection}>
        <Text style={styles.titleLine}>A little way.</Text>
        <Text style={styles.titleLine}>A lasting difference.</Text>
        <Text style={styles.subtitle}>
          Claim surplus food for {orgLabel} to distribute in your community.
        </Text>
      </View>

      {isUnverifiedVolunteer && (
        <View style={styles.expiredCard}>
          <Ionicons name="time-outline" size={18} color={AmanahColors.amber} />
          <View style={styles.expiredDetails}>
            <Text style={styles.expiredTitle}>Pending Organization Verification</Text>
            <Text style={styles.expiredSubtitle}>
              Ask {orgLabel} to approve your volunteer account before claiming donations.
            </Text>
          </View>
          <TouchableOpacity activeOpacity={0.7} onPress={refreshUserProfile}>
            <Text style={styles.compactLink}>Refresh</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Filter Chips */}
      <View style={styles.filtersRow}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setSelectedFilter('all')}
          style={[
            styles.filterChip,
            selectedFilter === 'all' ? styles.filterChipActive : styles.filterChipInactive,
          ]}>
          <Feather
            name="sliders"
            size={12}
            color={selectedFilter === 'all' ? AmanahColors.primary : AmanahColors.textSecondary}
          />
          <Text
            style={[
              styles.filterChipText,
              selectedFilter === 'all' && styles.filterChipTextActive,
            ]}>
            All available
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setSelectedFilter('soon')}
          style={[
            styles.filterChip,
            selectedFilter === 'soon' ? styles.filterChipActive : styles.filterChipAmber,
          ]}>
          <Text
            style={[
              styles.filterChipTextAmber,
              selectedFilter === 'soon' && styles.filterChipTextActive,
            ]}>
            Collect soon
          </Text>
        </TouchableOpacity>
      </View>

      {/* List Header */}
      <View style={styles.listHeaderRow}>
        <View>
          <Text style={styles.listHeaderTitle}>
            {activeRescues.length} {activeRescues.length === 1 ? 'listing' : 'listings'} available
          </Text>
          <Text style={styles.listHeaderSubtitle}>
            {selectedFilter === 'soon'
              ? 'Expiring within 2h · Soonest deadline first.'
              : 'Sorted by soonest expiry · Collect before deadline.'}
          </Text>
        </View>
      </View>

      {/* Rescue Card 1 (Main/Hero) */}
      {mainRescue ? (
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => onSelectRescue(mainRescue)}
          style={styles.heroRescueCard}>
          <Image
            source={mainRescue.imageUri || require('@/assets/images/biryani_trays.jpg')}
            style={styles.heroCardImage}
            resizeMode="cover"
          />

          <View style={styles.heroCardContent}>
            {/* Pills row */}
            <View style={styles.cardBadgesRow}>
              <View style={styles.badgeAvailable}>
                <Text style={styles.badgeAvailableText}>
                  {mainRescue.status === 'claimed' ? 'Claimed' : 'Available'}
                </Text>
              </View>
              <View style={styles.badgeUrgent}>
                <Ionicons name="time-outline" size={12} color={AmanahColors.amber} />
                <Text style={styles.badgeUrgentText}>{mainRescue.timeLeft}</Text>
              </View>
            </View>

            <Text style={styles.rescueCardTitle}>{mainRescue.title}</Text>
            <Text style={styles.rescueCardSubtitle}>{mainRescue.subtitle}</Text>

            {/* Pickup Address */}
            <View style={styles.metaRow}>
              <Ionicons name="location-outline" size={14} color={AmanahColors.textSecondary} />
              <Text style={styles.metaText}>{mainRescue.pickupLocation}</Text>
            </View>

            {/* Distribution Info */}
            <View style={styles.partnerRow}>
              <Ionicons name="shield-checkmark-outline" size={14} color={AmanahColors.primary} />
              <Text style={styles.partnerText}>
                {mainRescue.servings} meals · Ready for organization pickup & distribution
              </Text>
            </View>

            {/* View Details Link */}
            <View style={styles.viewDetailsRow}>
              <Text style={styles.viewDetailsText}>View details</Text>
              <Feather name="arrow-up-right" size={16} color={AmanahColors.primary} />
            </View>
          </View>
        </TouchableOpacity>
      ) : (
        <View style={styles.expiredCard}>
          <Ionicons name="cube-outline" size={18} color={AmanahColors.textMuted} />
          <View style={styles.expiredDetails}>
            <Text style={styles.expiredTitle}>No active surplus listings right now</Text>
            <Text style={styles.expiredSubtitle}>Check back soon for new donor listings.</Text>
          </View>
        </View>
      )}

      {/* Additional Active Rescues */}
      {additionalRescues.map((item) => (
        <TouchableOpacity
          key={item.id}
          activeOpacity={0.85}
          onPress={() => onSelectRescue(item)}
          style={styles.compactRescueCard}>
          <Image
            source={item.imageUri || require('@/assets/images/bread_daal.jpg')}
            style={styles.compactThumb}
            resizeMode="cover"
          />
          <View style={styles.compactDetails}>
            <Text style={styles.compactTitle}>{item.title}</Text>
            <Text style={styles.compactSubtitle}>{item.subtitle}</Text>
            <View style={styles.compactActionRow}>
              <Text style={styles.compactDeadline}>{item.collectDeadline}</Text>
              <Text style={styles.compactDot}>·</Text>
              <Text style={styles.compactLink}>View details →</Text>
            </View>
          </View>
        </TouchableOpacity>
      ))}

      {/* Expired Rescues */}
      {expiredRescues.map((expired) => (
        <View key={expired.id} style={styles.expiredCard}>
          <Ionicons name="time-outline" size={16} color={AmanahColors.textMuted} />
          <View style={styles.expiredDetails}>
            <Text style={styles.expiredTitle}>{expired.title}</Text>
            <Text style={styles.expiredSubtitle}>
              {expired.collectDeadline} · No longer claimable
            </Text>
          </View>
          <Feather name="lock" size={14} color={AmanahColors.textMuted} />
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: AmanahColors.background,
  },
  contentContainer: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 28,
  },
  headerSection: {
    marginBottom: 16,
  },
  titleLine: {
    fontSize: 24,
    fontWeight: '800',
    color: AmanahColors.text,
    lineHeight: 29,
  },
  subtitle: {
    fontSize: 13,
    color: AmanahColors.textSecondary,
    marginTop: 6,
  },
  searchBar: {
    backgroundColor: AmanahColors.card,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  searchLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchLocationText: {
    fontSize: 13,
    fontWeight: '600',
    color: AmanahColors.text,
  },
  filterIconButton: {
    padding: 4,
  },
  mapCard: {
    backgroundColor: '#E4ECE5',
    borderRadius: Radius.xl,
    padding: 14,
    marginBottom: 14,
    overflow: 'hidden',
  },
  mapCanvas: {
    height: 100,
    position: 'relative',
    justifyContent: 'center',
  },
  mapRoadHorizontal: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 52,
    height: 8,
    backgroundColor: '#FFFFFF',
    opacity: 0.85,
    borderRadius: 4,
  },
  mapRoadDiagonal: {
    position: 'absolute',
    left: -20,
    right: -20,
    top: 36,
    height: 6,
    backgroundColor: '#FFFFFF',
    opacity: 0.7,
    transform: [{ rotate: '18deg' }],
  },
  mapRoadVertical: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '32%',
    width: 6,
    backgroundColor: '#FFFFFF',
    opacity: 0.6,
  },
  mapAreaLabel: {
    position: 'absolute',
    top: 8,
    left: 10,
    fontSize: 10,
    fontWeight: '700',
    color: AmanahColors.textSecondary,
    letterSpacing: 0.8,
  },
  mapPinPill: {
    position: 'absolute',
    top: 26,
    right: 48,
    backgroundColor: AmanahColors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radius.full,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  mapPinText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  mapSecondaryPin: {
    position: 'absolute',
    bottom: 8,
    right: 32,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: AmanahColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapDotMarker: {
    position: 'absolute',
    top: 50,
    left: '31%',
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: AmanahColors.primary,
  },
  mapFooterText: {
    fontSize: 11,
    color: AmanahColors.textSecondary,
    marginTop: 6,
  },
  filtersRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 18,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
  },
  filterChipActive: {
    backgroundColor: AmanahColors.primaryLight,
  },
  filterChipInactive: {
    backgroundColor: AmanahColors.card,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
  },
  filterChipAmber: {
    backgroundColor: AmanahColors.amberLight,
  },
  filterChipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: AmanahColors.textSecondary,
  },
  filterChipTextActive: {
    color: AmanahColors.primary,
  },
  filterChipTextAmber: {
    fontSize: 11.5,
    fontWeight: '600',
    color: AmanahColors.amber,
  },
  listHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  listHeaderTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: AmanahColors.text,
  },
  listHeaderSubtitle: {
    fontSize: 11,
    color: AmanahColors.textSecondary,
    marginTop: 2,
  },
  listViewToggle: {
    fontSize: 12,
    fontWeight: '600',
    color: AmanahColors.primary,
  },
  heroRescueCard: {
    backgroundColor: AmanahColors.card,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    overflow: 'hidden',
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  heroCardImage: {
    width: '100%',
    height: 140,
  },
  heroCardContent: {
    padding: 14,
  },
  cardBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  badgeAvailable: {
    backgroundColor: AmanahColors.primaryLight,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: Radius.full,
  },
  badgeAvailableText: {
    fontSize: 11,
    fontWeight: '600',
    color: AmanahColors.primary,
  },
  badgeUrgent: {
    backgroundColor: AmanahColors.amberLight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: Radius.full,
  },
  badgeUrgentText: {
    fontSize: 11,
    fontWeight: '600',
    color: AmanahColors.amber,
  },
  rescueCardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: AmanahColors.text,
    marginBottom: 2,
  },
  rescueCardSubtitle: {
    fontSize: 12,
    color: AmanahColors.textSecondary,
    marginBottom: 12,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 6,
  },
  metaText: {
    fontSize: 12,
    color: AmanahColors.textSecondary,
  },
  partnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  partnerText: {
    fontSize: 12,
    fontWeight: '500',
    color: AmanahColors.text,
  },
  viewDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: AmanahColors.cardBorder,
  },
  viewDetailsText: {
    fontSize: 13,
    fontWeight: '700',
    color: AmanahColors.primary,
  },
  compactRescueCard: {
    backgroundColor: AmanahColors.card,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  compactThumb: {
    width: 60,
    height: 60,
    borderRadius: Radius.md,
  },
  compactDetails: {
    flex: 1,
  },
  compactTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: AmanahColors.text,
  },
  compactSubtitle: {
    fontSize: 11.5,
    color: AmanahColors.textSecondary,
    marginTop: 2,
  },
  compactActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  compactDeadline: {
    fontSize: 11,
    fontWeight: '600',
    color: AmanahColors.text,
  },
  compactDot: {
    fontSize: 11,
    color: AmanahColors.textMuted,
  },
  compactLink: {
    fontSize: 11,
    fontWeight: '700',
    color: AmanahColors.primary,
  },
  expiredCard: {
    backgroundColor: AmanahColors.cardSubtle,
    borderRadius: Radius.md,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
  },
  expiredDetails: {
    flex: 1,
  },
  expiredTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: AmanahColors.textMuted,
  },
  expiredSubtitle: {
    fontSize: 11,
    color: AmanahColors.textMuted,
    marginTop: 1,
  },
});
