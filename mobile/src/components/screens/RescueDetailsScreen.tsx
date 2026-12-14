import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons, Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { AmanahColors, Radius } from '@/constants/theme';
import { useApp, RescueItem } from '@/context/AppContext';

interface RescueDetailsScreenProps {
  rescue: RescueItem;
  onBack: () => void;
  onClaimSuccess: () => void;
  onEdit?: (rescue: RescueItem) => void;
  onDeleted?: () => void;
}

export function RescueDetailsScreen({
  rescue,
  onBack,
  onClaimSuccess,
  onEdit,
  onDeleted,
}: RescueDetailsScreenProps) {
  const {
    claimRescue,
    deleteDonationItem,
    role,
    currentUser,
    rescues,
    myDonations,
    setActiveRescueId,
  } = useApp();
  const currentRescue =
    myDonations.find((r) => r.id === rescue.id) ||
    rescues.find((r) => r.id === rescue.id) ||
    rescue;
  const isDonor = role === 'donor';
  const isUnverifiedVolunteer = role === 'volunteer' && !currentUser?.isVerified;
  const isClaimedByCurrentVolunteer =
    !isDonor &&
    currentRescue.claimedBy === currentUser?.id &&
    (currentRescue.status === 'claimed' || currentRescue.status === 'collected');
  const [isClaiming, setIsClaiming] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const volunteerOrgName =
    currentUser?.organizationName || currentUser?.name || 'Your Organization';
  const claimedOrgName =
    currentRescue.claimerOrganization || currentRescue.claimerName || 'Assigned Organization';

  const handleDelete = () => {
    if (isDeleting) return;
    Alert.alert(
      'Delete Donation',
      'Are you sure you want to delete this donation permanently?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setIsDeleting(true);
            try {
              await deleteDonationItem(currentRescue.id);
              Alert.alert('Deleted', 'Your donation has been removed.');
              if (onDeleted) {
                onDeleted();
              } else {
                onBack();
              }
            } catch (error: any) {
              const msg =
                error?.response?.data?.message ||
                error?.message ||
                'Could not delete donation. Please try again.';
              Alert.alert('Delete Failed', msg);
            } finally {
              setIsDeleting(false);
            }
          },
        },
      ]
    );
  };

  const handleClaim = async () => {
    if (isClaiming) return;
    setIsClaiming(true);
    try {
      await claimRescue(currentRescue.id);
      Alert.alert(
        'Rescue Claimed!',
        `This donation is now exclusively reserved for you. Please head to ${currentRescue.pickupLocation} for pickup.`,
        [{ text: 'Start Pickup', onPress: onClaimSuccess }]
      );
    } catch (error: any) {
      const msg =
        error?.response?.data?.message ||
        error?.message ||
        'Could not claim this rescue. Please try again.';
      Alert.alert('Claim Failed', msg);
    } finally {
      setIsClaiming(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      showsVerticalScrollIndicator={false}>
      {/* Hero Image */}
      <Image
        source={rescue.imageUri || require('@/assets/images/biryani_trays.jpg')}
        style={styles.heroImage}
        resizeMode="cover"
      />

      {/* Badges Row */}
      <View style={styles.badgeRow}>
        <View style={styles.availableBadge}>
          <Ionicons name="cube-outline" size={13} color={AmanahColors.primary} />
          <Text style={styles.availableBadgeText}>
            {currentRescue.status === 'claimed'
              ? isDonor
                ? 'Claimed by volunteer'
                : 'Already claimed'
              : currentRescue.status === 'collected'
              ? 'Collected · In transit'
              : currentRescue.status === 'delivered'
              ? 'Delivered'
              : currentRescue.status === 'rejected'
              ? 'Rejected'
              : currentRescue.status === 'expired'
              ? 'Expired'
              : isDonor
              ? 'Listed · Available'
              : 'Available to claim'}
          </Text>
        </View>
        <View style={styles.urgentBadge}>
          <Ionicons name="time-outline" size={13} color={AmanahColors.amber} />
          <Text style={styles.urgentBadgeText}>{currentRescue.timeLeft}</Text>
        </View>
      </View>

      {/* Titles */}
      <Text style={styles.title}>{currentRescue.title}</Text>
      <Text style={styles.subtitle}>{currentRescue.subtitle}</Text>

      {/* Collect deadline row */}
      <View style={styles.deadlineContainer}>
        <Ionicons name="time-outline" size={15} color={AmanahColors.amber} />
        <Text style={styles.deadlineLabel}>Collect by {currentRescue.collectDeadline}</Text>
      </View>

      {/* Donor OTP & Rejection Feedback */}
      {isDonor &&
        currentRescue.pickupOtp &&
        (currentRescue.status === 'claimed' || currentRescue.status === 'available') && (
          <View style={styles.otpCard}>
            <View style={styles.otpCardTop}>
              <MaterialCommunityIcons name="shield-key-outline" size={16} color={AmanahColors.primary} />
              <Text style={styles.otpCardTitle}>PICKUP VERIFICATION OTP</Text>
            </View>
            <Text style={styles.otpCardCode}>
              {currentRescue.pickupOtp.replace(/(\d{3})(\d{3})/, '$1 $2')}
            </Text>
            <Text style={styles.otpCardHint}>
              Provide this OTP to the volunteer when they arrive at the pickup location.
            </Text>
          </View>
        )}

      {currentRescue.status === 'rejected' && (
        <View style={styles.rejectedCard}>
          <Text style={styles.rejectedCardTitle}>Rejected at Pickup Inspection</Text>
          <Text style={styles.rejectedCardText}>
            Reason: {currentRescue.rejectionReason || 'Food did not pass quality inspection.'}
          </Text>
        </View>
      )}

      {/* Logistics Details Card */}
      <View style={styles.logisticsCard}>
        {/* Pickup Row */}
        <View style={styles.logisticsItem}>
          <View style={styles.logisticsIconContainer}>
            <Ionicons name="location-outline" size={16} color={AmanahColors.primary} />
          </View>
          <View style={styles.logisticsItemContent}>
            <Text style={styles.logisticsItemTitle}>Pickup Address</Text>
            <Text style={styles.logisticsItemText}>{currentRescue.pickupLocation}</Text>
          </View>
        </View>

        <View style={styles.divider} />

        {/* Donor Contact Preview Row */}
        <View style={styles.logisticsItem}>
          <View style={styles.logisticsItemContent}>
            <Text style={styles.logisticsItemTitle}>
              {isDonor ? `${currentRescue.donorName} (You)` : `${currentRescue.donorName} - Donor contact`}
            </Text>
            <Text style={styles.logisticsItemText}>
              {isDonor ? 'Pickup contact shown to volunteer' : 'Coordinate access after claiming'}
            </Text>
          </View>
          <View style={styles.chatIconPlaceholder}>
            <Ionicons name="chatbubble-outline" size={16} color={AmanahColors.textMuted} />
          </View>
        </View>
      </View>

      {/* Section: Know before you collect */}
      <Text style={styles.sectionHeader}>Know before you collect</Text>

      {/* 2 Stats Cards */}
      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>PREPARED</Text>
          <Text style={styles.statValue}>{currentRescue.preparedTime}</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>FOOD CATEGORY</Text>
          <Text style={styles.statValue}>{currentRescue.category}</Text>
        </View>
      </View>

      {/* Donor reports text */}
      <Text style={styles.donorReportsText}>
        Donor reports: {currentRescue.storageNotes}
      </Text>

      {/* Distributing Organization Card */}
      <View style={styles.verifiedCard}>
        <View style={styles.verifiedHeader}>
          <Ionicons name="checkmark-circle-outline" size={14} color={AmanahColors.primary} />
          <Text style={styles.verifiedHeaderText}>
            {isDonor ? 'DISTRIBUTION STATUS' : 'DISTRIBUTING ORGANIZATION'}
          </Text>
        </View>

        <View style={styles.verifiedBody}>
          <MaterialCommunityIcons
            name="home-heart"
            size={20}
            color={AmanahColors.primary}
            style={{ marginTop: 2 }}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.verifiedOrgName}>
              {isDonor
                ? currentRescue.status === 'claimed' ||
                  currentRescue.status === 'collected' ||
                  currentRescue.status === 'delivered'
                  ? claimedOrgName
                  : 'Awaiting Organization Volunteer'
                : volunteerOrgName}
            </Text>
            <Text style={styles.verifiedDistance}>
              {isDonor
                ? currentRescue.status === 'claimed' ||
                  currentRescue.status === 'collected' ||
                  currentRescue.status === 'delivered'
                  ? currentRescue.claimerAddress || 'Claimed for community distribution'
                  : 'Verified organization volunteers can claim and distribute this food'
                : currentUser?.address || 'Collecting and distributing through your organization'}
            </Text>
            <Text style={styles.verifiedCapacity}>
              Batch size: {currentRescue.servings} servings
            </Text>
          </View>
        </View>

        <Text style={styles.verifiedDisclaimer}>
          Volunteers collect on behalf of their registered organization for community distribution.
        </Text>
      </View>

      {/* General Liability Notice */}
      <View style={styles.liabilityNotice}>
        <Ionicons name="information-circle-outline" size={17} color={AmanahColors.primary} />
        <Text style={styles.liabilityText}>
          Donors and receiving organizations are responsible for food condition and suitability.
          Amanah coordinates; it does not certify food safety.
        </Text>
      </View>

      {/* Big Action CTA */}
      {isDonor ? (
        <>
          <View style={styles.donorActionsRow}>
            {onEdit && (
              <TouchableOpacity
                activeOpacity={0.85}
                disabled={isDeleting}
                onPress={() => onEdit(currentRescue)}
                style={styles.editButton}>
                <Feather name="edit-2" size={16} color={AmanahColors.primary} />
                <Text style={styles.editButtonText}>Edit donation</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              activeOpacity={0.85}
              disabled={isDeleting}
              onPress={handleDelete}
              style={[styles.deleteButton, isDeleting && { opacity: 0.6 }]}>
              {isDeleting ? (
                <ActivityIndicator color="#DC2626" size="small" />
              ) : (
                <>
                  <Feather name="trash-2" size={16} color="#DC2626" />
                  <Text style={styles.deleteButtonText}>Delete</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {currentRescue.status === 'claimed' || currentRescue.status === 'collected' || currentRescue.status === 'delivered' || currentRescue.status === 'rejected' ? (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                setActiveRescueId(currentRescue.id);
                onClaimSuccess();
              }}
              style={styles.claimButton}>
              <Text style={styles.claimButtonText}>
                {currentRescue.status === 'rejected' ? 'View inspection report' : 'Track pickup status'}
              </Text>
              <MaterialCommunityIcons name="routes" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={onBack}
              style={styles.claimButton}>
              <Text style={styles.claimButtonText}>Back to My donations</Text>
            </TouchableOpacity>
          )}
          <Text style={styles.claimDisclaimer}>
            {currentRescue.status === 'claimed'
              ? 'A verified volunteer has claimed this donation. Share your OTP upon arrival.'
              : currentRescue.status === 'collected'
              ? 'Food has been verified with OTP and accepted for distribution.'
              : currentRescue.status === 'delivered'
              ? 'This donation has been distributed to the community.'
              : currentRescue.status === 'rejected'
              ? `Rejected: ${currentRescue.rejectionReason || 'Quality check failed.'}`
              : currentRescue.status === 'expired'
              ? 'This listing passed its collection deadline.'
              : 'Visible to nearby volunteers until claimed or expired.'}
          </Text>
        </>
      ) : (
        <>
          <TouchableOpacity
            activeOpacity={0.85}
            disabled={
              isClaiming ||
              isUnverifiedVolunteer ||
              (currentRescue.status !== 'available' && !isClaimedByCurrentVolunteer)
            }
            onPress={() => {
              if (isClaimedByCurrentVolunteer) {
                setActiveRescueId(currentRescue.id);
                onClaimSuccess();
                return;
              }
              handleClaim();
            }}
            style={[
              styles.claimButton,
              (isClaiming ||
                isUnverifiedVolunteer ||
                (currentRescue.status !== 'available' && !isClaimedByCurrentVolunteer)) && {
                opacity: 0.6,
              },
            ]}>
            {isClaiming ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Text style={styles.claimButtonText}>
                  {isUnverifiedVolunteer
                    ? 'Awaiting Org Verification'
                    : isClaimedByCurrentVolunteer
                    ? currentRescue.status === 'collected'
                      ? 'Continue to Delivery'
                      : 'Enter OTP & Inspect Pickup'
                    : currentRescue.status === 'available'
                    ? 'Claim this rescue'
                    : `Status: ${currentRescue.status}`}
                </Text>
                <MaterialCommunityIcons
                  name={isClaimedByCurrentVolunteer ? 'key-variant' : 'handshake-outline'}
                  size={18}
                  color="#FFFFFF"
                />
              </>
            )}
          </TouchableOpacity>

          <Text style={styles.claimDisclaimer}>
            {isUnverifiedVolunteer
              ? `${volunteerOrgName} must verify your volunteer account before you can claim donations.`
              : isClaimedByCurrentVolunteer
              ? 'You claimed this pickup. Enter the donor OTP on site, then accept or reject the food.'
              : `Claiming reserves this donation for ${volunteerOrgName}. Deadline: ${currentRescue.collectDeadline}.`}
          </Text>
        </>
      )}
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
    paddingTop: 4,
    paddingBottom: 28,
  },
  heroImage: {
    width: '100%',
    height: 180,
    borderRadius: Radius.xl,
    marginBottom: 12,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  availableBadge: {
    backgroundColor: AmanahColors.primaryLight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  availableBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: AmanahColors.primary,
  },
  urgentBadge: {
    backgroundColor: AmanahColors.amberLight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  urgentBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: AmanahColors.amber,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: AmanahColors.text,
    marginBottom: 3,
  },
  subtitle: {
    fontSize: 13,
    color: AmanahColors.textSecondary,
    marginBottom: 10,
  },
  deadlineContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 16,
  },
  deadlineLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: AmanahColors.amber,
  },
  logisticsCard: {
    backgroundColor: AmanahColors.card,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    padding: 14,
    marginBottom: 18,
  },
  logisticsItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  logisticsIconContainer: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: AmanahColors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  logisticsItemContent: {
    flex: 1,
  },
  logisticsItemTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: AmanahColors.text,
    marginBottom: 2,
  },
  logisticsItemText: {
    fontSize: 11.5,
    color: AmanahColors.textSecondary,
    lineHeight: 16,
  },
  chatIconPlaceholder: {
    padding: 6,
  },
  divider: {
    height: 1,
    backgroundColor: AmanahColors.cardBorder,
    marginVertical: 12,
  },
  sectionHeader: {
    fontSize: 15,
    fontWeight: '700',
    color: AmanahColors.text,
    marginBottom: 10,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  statBox: {
    flex: 1,
    backgroundColor: AmanahColors.card,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    padding: 12,
  },
  statLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: AmanahColors.textMuted,
    marginBottom: 4,
    letterSpacing: 0.5,
  },
  statValue: {
    fontSize: 14,
    fontWeight: '700',
    color: AmanahColors.text,
  },
  donorReportsText: {
    fontSize: 12,
    color: AmanahColors.textSecondary,
    lineHeight: 17,
    marginBottom: 16,
  },
  verifiedCard: {
    backgroundColor: '#E7EFEA',
    borderRadius: Radius.lg,
    padding: 14,
    marginBottom: 14,
  },
  verifiedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  verifiedHeaderText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: AmanahColors.primary,
    letterSpacing: 0.5,
  },
  otpCard: {
    backgroundColor: '#F1F8F4',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: '#C5DEC9',
    padding: 14,
    marginBottom: 14,
    alignItems: 'center',
  },
  otpCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  otpCardTitle: {
    fontSize: 10.5,
    fontWeight: '800',
    color: AmanahColors.primary,
    letterSpacing: 0.6,
  },
  otpCardCode: {
    fontSize: 26,
    fontWeight: '800',
    color: AmanahColors.text,
    letterSpacing: 3,
    marginVertical: 2,
  },
  otpCardHint: {
    fontSize: 11.5,
    color: AmanahColors.textSecondary,
    textAlign: 'center',
  },
  rejectedCard: {
    backgroundColor: '#FEF2F2',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: 14,
    marginBottom: 14,
  },
  rejectedCardTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#B91C1C',
    marginBottom: 3,
  },
  rejectedCardText: {
    fontSize: 12,
    color: '#7F1D1D',
    lineHeight: 17,
  },
  verifiedBody: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 8,
  },
  verifiedOrgName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: AmanahColors.text,
  },
  verifiedDistance: {
    fontSize: 11.5,
    color: AmanahColors.textSecondary,
    marginTop: 2,
  },
  verifiedCapacity: {
    fontSize: 11.5,
    color: AmanahColors.text,
    marginTop: 2,
  },
  verifiedDisclaimer: {
    fontSize: 10,
    color: AmanahColors.textSecondary,
    fontStyle: 'italic',
  },
  liabilityNotice: {
    backgroundColor: '#EDF3EE',
    borderRadius: Radius.md,
    padding: 12,
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  liabilityText: {
    flex: 1,
    fontSize: 11,
    color: AmanahColors.textSecondary,
    lineHeight: 16,
  },
  claimButton: {
    backgroundColor: AmanahColors.primary,
    borderRadius: Radius.lg,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 8,
  },
  claimButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  claimDisclaimer: {
    fontSize: 11,
    color: AmanahColors.textMuted,
    textAlign: 'center',
    lineHeight: 15,
  },
  donorActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  editButton: {
    flex: 1,
    backgroundColor: AmanahColors.primaryLight,
    borderRadius: Radius.lg,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  editButtonText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: AmanahColors.primary,
  },
  deleteButton: {
    flex: 1,
    backgroundColor: '#FEE2E2',
    borderRadius: Radius.lg,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  deleteButtonText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#DC2626',
  },
});
