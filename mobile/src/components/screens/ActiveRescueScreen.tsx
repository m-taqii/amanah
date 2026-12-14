import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  StyleSheet,
  Alert,
  Linking,
  ActivityIndicator,
} from 'react-native';
import { Ionicons, Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { AmanahColors, Radius } from '@/constants/theme';
import { useApp } from '@/context/AppContext';

const REJECTION_PRESETS = [
  'Bad smell / spoiled food',
  'Food contaminated or unsafe packaging',
  'Significantly lower quantity than listed',
  'Food already stale / cold',
];

function formatOtpDigits(otp?: string | null): string {
  if (!otp) return '';
  const digits = otp.replace(/\D/g, '');
  if (digits.length === 6) {
    return `${digits.slice(0, 3)} ${digits.slice(3)}`;
  }
  return otp;
}

interface ActiveRescueScreenProps {
  onBack: () => void;
}

export function ActiveRescueScreen({ onBack }: ActiveRescueScreenProps) {
  const {
    role,
    myDonations,
    activeRescueId,
    setActiveRescueId,
    verifyPickupOtpForRescue,
    acceptRescuePickup,
    rejectRescuePickup,
    confirmDelivered,
    refreshDonations,
    isLoadingDonations,
    currentUser,
  } = useApp();

  const [otpInput, setOtpInput] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [submittingDecision, setSubmittingDecision] = useState(false);
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [confirmingDelivery, setConfirmingDelivery] = useState(false);

  const pool = myDonations;
  const activeRescue =
    pool.find((r) => r.id === activeRescueId) ||
    pool.find((r) => r.status === 'claimed' || r.status === 'collected') ||
    pool[0];

  const rescueStatus = activeRescue?.status || 'claimed';
  const isCollectedOrLater = rescueStatus === 'collected' || rescueStatus === 'delivered';
  const isRejected = rescueStatus === 'rejected';
  const isOtpVerified = Boolean(activeRescue?.isOtpVerified);

  const firstName = currentUser?.name?.split(' ')[0] || 'Friend';
  const isDonor = role === 'donor';
  const distributingOrgName = isDonor
    ? activeRescue?.claimerOrganization || activeRescue?.claimerName || 'Awaiting volunteer organization'
    : currentUser?.organizationName || currentUser?.name || 'Your Organization';
  const distributingOrgAddress = isDonor
    ? activeRescue?.claimerAddress || 'Distribution center assigned once claimed'
    : currentUser?.address || 'Organization distribution address';

  if (!activeRescue) {
    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}>
        <View style={styles.titleSection}>
          <Text style={styles.title}>No active rescue yet</Text>
          <Text style={styles.subtitle}>
            {role === 'donor'
              ? 'Post a food surplus donation to track pickup progress here.'
              : 'Claim an available listing from the Available tab to start collection.'}
          </Text>
        </View>
        <TouchableOpacity activeOpacity={0.8} onPress={onBack} style={styles.directionsButton}>
          <Text style={styles.directionsButtonText}>Go back</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  const handlePhoneCall = (name: string, phone: string) => {
    Alert.alert(`Call ${name}`, `Calling ${phone}...`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Call', onPress: () => Linking.openURL(`tel:${phone}`).catch(() => {}) },
    ]);
  };

  const handleMessage = (name: string) => {
    Alert.alert(`Message ${name}`, `Opening chat with ${name}...`, [
      { text: 'OK' },
    ]);
  };

  const handleVerifyOtp = async () => {
    const cleanOtp = otpInput.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      Alert.alert('Invalid OTP', 'Please enter the 6-digit pickup OTP provided by the donor.');
      return;
    }

    setVerifyingOtp(true);
    try {
      await verifyPickupOtpForRescue(activeRescue.id, cleanOtp);
      setOtpInput('');
      Alert.alert(
        'OTP Verified',
        'Please inspect the food quality carefully, then choose Accept or Reject.'
      );
    } catch (error: any) {
      const msg =
        error?.response?.data?.message ||
        error?.message ||
        'Incorrect OTP. Please ask the donor for the 6-digit code.';
      Alert.alert('Verification Failed', msg);
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleAcceptPickup = () => {
    Alert.alert(
      'Accept & Collect Food',
      `Confirm that the ${activeRescue.servings} meal portions look good and are ready for distribution?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Accept & Collect',
          onPress: async () => {
            setSubmittingDecision(true);
            try {
              await acceptRescuePickup(activeRescue.id);
              setShowRejectForm(false);
              Alert.alert(
                'Food Accepted',
                `Collection confirmed. Proceed to distribute with ${distributingOrgName}.`
              );
            } catch (error: any) {
              const msg =
                error?.response?.data?.message ||
                error?.message ||
                'Could not accept pickup. Please try again.';
              Alert.alert('Action Failed', msg);
            } finally {
              setSubmittingDecision(false);
            }
          },
        },
      ]
    );
  };

  const handleConfirmReject = () => {
    const cleanReason = rejectionReason.trim();
    if (cleanReason.length < 3) {
      Alert.alert(
        'Reason Required',
        'Please select or type the reason for rejecting this food (e.g. bad smell, spoiled).'
      );
      return;
    }

    Alert.alert(
      'Reject Donation',
      `Reject "${activeRescue.title}" due to: "${cleanReason}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm Reject',
          style: 'destructive',
          onPress: async () => {
            setSubmittingDecision(true);
            try {
              await rejectRescuePickup(activeRescue.id, cleanReason);
              setShowRejectForm(false);
              setRejectionReason('');
              Alert.alert(
                'Pickup Rejected',
                'The rejection reason has been saved for the donor and your organization.'
              );
            } catch (error: any) {
              const msg =
                error?.response?.data?.message ||
                error?.message ||
                'Could not record rejection. Please try again.';
              Alert.alert('Action Failed', msg);
            } finally {
              setSubmittingDecision(false);
            }
          },
        },
      ]
    );
  };

  const handleDelivery = () => {
    Alert.alert(
      'Confirm Distribution',
      `Has ${distributingOrgName} distributed the ${activeRescue.servings} meal portions?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm Distributed',
          onPress: async () => {
            setConfirmingDelivery(true);
            try {
              await confirmDelivered();
              Alert.alert(
                'Mission Complete!',
                `JazakAllah! ${activeRescue.servings} meals were distributed to the community.`
              );
            } catch (error: any) {
              const msg =
                error?.response?.data?.message ||
                error?.message ||
                'Could not mark donation delivered. Please try again.';
              Alert.alert('Update Failed', msg);
            } finally {
              setConfirmingDelivery(false);
            }
          },
        },
      ]
    );
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isLoadingDonations}
          onRefresh={refreshDonations}
          tintColor={AmanahColors.primary}
        />
      }>
      {/* Hero Title */}
      <View style={[styles.titleSection, styles.titleHeaderRow]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>
            {isDonor ? 'Donation status.' : "You're the connection."}
          </Text>
          <Text style={styles.subtitle}>
            {isDonor ? 'Donation' : 'Rescue'} {activeRescue.id} · {activeRescue.servings} meal portions
          </Text>
        </View>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={refreshDonations}
          disabled={isLoadingDonations}
          style={styles.refreshChip}>
          {isLoadingDonations ? (
            <ActivityIndicator size="small" color={AmanahColors.primary} />
          ) : (
            <Ionicons name="refresh-outline" size={16} color={AmanahColors.primary} />
          )}
        </TouchableOpacity>
      </View>

      {/* Switcher when multiple donations/rescues exist */}
      {pool.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.switcherRow}>
          {pool.map((item) => {
            const isSelected = item.id === activeRescue.id;
            return (
              <TouchableOpacity
                key={item.id}
                activeOpacity={0.8}
                onPress={() => {
                  setActiveRescueId(item.id);
                  setOtpInput('');
                  setShowRejectForm(false);
                  setRejectionReason('');
                }}
                style={[styles.switcherChip, isSelected && styles.switcherChipActive]}>
                <Text
                  numberOfLines={1}
                  style={[styles.switcherChipText, isSelected && styles.switcherChipTextActive]}>
                  {item.id} · {item.status}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {/* Reserved / Status Banner */}
      <View style={[styles.reservedBanner, isRejected && styles.rejectedBanner]}>
        <View style={styles.reservedTopRow}>
          <Feather
            name={isRejected ? 'alert-triangle' : isDonor ? 'package' : 'lock'}
            size={14}
            color="#FFFFFF"
          />
          <Text style={styles.reservedTitle}>
            {isRejected
              ? 'Pickup Rejected at Inspection'
              : isDonor
              ? rescueStatus === 'claimed'
                ? `Claimed by ${distributingOrgName}`
                : rescueStatus === 'collected'
                ? `Collected by ${distributingOrgName}`
                : rescueStatus === 'delivered'
                ? `Distributed by ${distributingOrgName}`
                : 'Live for volunteer organizations'
              : rescueStatus === 'collected'
              ? `Collected for ${distributingOrgName}`
              : rescueStatus === 'delivered'
              ? `Delivered by ${distributingOrgName}`
              : `Reserved for ${distributingOrgName}`}
          </Text>
        </View>
        <Text style={[styles.reservedSubtext, isRejected && styles.rejectedSubtext]}>
          {isRejected
            ? `Reason recorded: ${activeRescue.rejectionReason || 'Food quality check failed.'}`
            : isDonor
            ? rescueStatus === 'claimed'
              ? `${distributingOrgName} has reserved this batch. Share your Pickup OTP when the volunteer arrives.`
              : rescueStatus === 'collected'
              ? 'OTP verified and food accepted by the volunteer. Delivery to community is underway.'
              : rescueStatus === 'delivered'
              ? 'Food has been delivered and distributed cleanly.'
              : 'Your listing is visible to verified organization volunteers. You will see status updates once claimed.'
            : `Claimed by ${firstName} on behalf of ${distributingOrgName} for community distribution.`}
        </Text>
      </View>

      {/* Donor Pickup OTP Display */}
      {isDonor && activeRescue.pickupOtp && (rescueStatus === 'claimed' || rescueStatus === 'available') && (
        <View style={styles.otpDonorCard}>
          <View style={styles.otpHeaderRow}>
            <MaterialCommunityIcons name="shield-key-outline" size={18} color={AmanahColors.primary} />
            <Text style={styles.otpCardLabel}>DONOR PICKUP OTP</Text>
            {isOtpVerified && (
              <View style={styles.otpVerifiedPill}>
                <Text style={styles.otpVerifiedPillText}>Verified by volunteer</Text>
              </View>
            )}
          </View>
          <Text style={styles.otpCodeLarge}>{formatOtpDigits(activeRescue.pickupOtp)}</Text>
          <Text style={styles.otpHintText}>
            Give this 6-digit code to the volunteer only when they reach the pickup location.
          </Text>
        </View>
      )}

      {/* Rejected Detail Box */}
      {isRejected && (
        <View style={styles.rejectionAlertCard}>
          <View style={styles.rejectionAlertHeader}>
            <Ionicons name="close-circle" size={18} color="#DC2626" />
            <Text style={styles.rejectionAlertTitle}>Food Inspection Rejected</Text>
          </View>
          <Text style={styles.rejectionAlertBody}>
            Reason: {activeRescue.rejectionReason || 'Food could not be accepted at pickup.'}
          </Text>
        </View>
      )}

      {/* Stepper Progress Bar */}
      <View style={styles.stepperContainer}>
        <View style={styles.stepItem}>
          <View style={[styles.stepBar, styles.stepBarActive]} />
          <Text style={[styles.stepText, styles.stepTextActive]}>Claimed</Text>
        </View>
        <View style={styles.stepItem}>
          <View
            style={[
              styles.stepBar,
              isRejected
                ? styles.stepBarRejected
                : isCollectedOrLater || isOtpVerified
                ? styles.stepBarActive
                : styles.stepBarInactive,
            ]}
          />
          <Text
            style={[
              styles.stepText,
              isRejected
                ? styles.stepTextRejected
                : isCollectedOrLater || isOtpVerified
                ? styles.stepTextActive
                : styles.stepTextInactive,
            ]}>
            {isRejected ? 'Rejected' : 'OTP & Inspect'}
          </Text>
        </View>
        <View style={styles.stepItem}>
          <View
            style={[
              styles.stepBar,
              rescueStatus === 'delivered' ? styles.stepBarActive : styles.stepBarInactive,
            ]}
          />
          <Text
            style={[
              styles.stepText,
              rescueStatus === 'delivered' ? styles.stepTextActive : styles.stepTextInactive,
            ]}>
            Delivery
          </Text>
        </View>
      </View>

      {/* Current Objective Header */}
      <View style={styles.objectiveHeaderRow}>
        <Text style={styles.objectiveTitle}>
          {isRejected
            ? 'Closed: rejected at pickup'
            : rescueStatus === 'claimed'
            ? isOtpVerified
              ? 'Next: inspect food & accept or reject'
              : 'Next: enter donor OTP at pickup'
            : rescueStatus === 'collected'
            ? `Next: distribute via ${distributingOrgName}`
            : rescueStatus === 'delivered'
            ? 'Completed: food distributed'
            : 'Listed for pickup'}
        </Text>
        <View style={[styles.inProgressBadge, isRejected && styles.rejectedBadge]}>
          <Text style={[styles.inProgressText, isRejected && styles.rejectedBadgeText]}>
            {isRejected
              ? 'Rejected'
              : rescueStatus === 'delivered'
              ? 'Completed'
              : 'In progress'}
          </Text>
        </View>
      </View>

      {/* Step 1 Card: Pickup */}
      <View style={styles.card}>
        <View style={styles.cardHeaderBadge}>
          <MaterialCommunityIcons
            name="cube-outline"
            size={14}
            color={AmanahColors.primary}
          />
          <Text style={styles.cardHeaderBadgeText}>
            {isRejected
              ? 'COLLECTION · REJECTED'
              : isCollectedOrLater
              ? 'COLLECTION · ACCEPTED'
              : 'COLLECTION · PENDING OTP'}
          </Text>
        </View>

        <Text style={styles.cardTitle}>{activeRescue.title}</Text>
        <Text style={styles.cardAddress}>{activeRescue.pickupLocation}</Text>

        <View style={styles.cardTimeRow}>
          <Ionicons name="time-outline" size={14} color={AmanahColors.amber} />
          <Text style={styles.cardTimeText}>Collect by {activeRescue.collectDeadline}</Text>
        </View>

        {/* Contact Row */}
        <View style={styles.contactRow}>
          <View style={styles.contactInfo}>
            <Text style={styles.contactName}>{activeRescue.donorName}</Text>
            <Text style={styles.contactRole}>Donor</Text>
          </View>
          <View style={styles.actionButtonsGroup}>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => handlePhoneCall(activeRescue.donorName, activeRescue.donorPhone || 'Unavailable')}
              style={styles.iconCircleButton}>
              <Ionicons name="call-outline" size={16} color={AmanahColors.primary} />
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => handleMessage(activeRescue.donorName)}
              style={styles.iconCircleButton}>
              <Ionicons name="chatbubble-outline" size={16} color={AmanahColors.primary} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Step 2 Card: Distributing Organization */}
      <View style={styles.card}>
        <View style={styles.cardHeaderBadge}>
          <MaterialCommunityIcons
            name="home-outline"
            size={14}
            color={AmanahColors.textSecondary}
          />
          <Text style={styles.cardHeaderBadgeTextMuted}>
            {isRejected
              ? 'DISTRIBUTION · CANCELLED'
              : rescueStatus === 'claimed'
              ? 'DISTRIBUTION · AWAITING OTP & INSPECTION'
              : rescueStatus === 'collected'
              ? 'DISTRIBUTION · IN PROGRESS'
              : 'DISTRIBUTION · COMPLETED'}
          </Text>
        </View>

        <Text style={styles.cardTitle}>{distributingOrgName}</Text>

        <View style={styles.verifiedTag}>
          <Ionicons name="checkmark-circle-outline" size={13} color={AmanahColors.primary} />
          <Text style={styles.verifiedTagText}>Distributing Organization</Text>
        </View>

        <Text style={styles.cardAddress}>{distributingOrgAddress}</Text>
        <Text style={styles.cardSubAddress}>Distributing {activeRescue.servings} meals</Text>

        {(activeRescue.claimerName || !isDonor) && (
          <View style={styles.contactRow}>
            <View style={styles.contactInfo}>
              <Text style={styles.contactName}>
                {isDonor ? activeRescue.claimerName : currentUser?.name || firstName}
              </Text>
              <Text style={styles.contactRole}>Organization volunteer</Text>
            </View>
            {Boolean(isDonor ? activeRescue.claimerPhone : currentUser?.phone) && (
              <View style={styles.actionButtonsGroup}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() =>
                    handlePhoneCall(
                      isDonor ? activeRescue.claimerName || 'Volunteer' : currentUser?.name || 'Volunteer',
                      (isDonor ? activeRescue.claimerPhone : currentUser?.phone) || ''
                    )
                  }
                  style={styles.iconCircleButton}>
                  <Ionicons name="call-outline" size={16} color={AmanahColors.primary} />
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
      </View>

      {/* Checklist Reminder Notice */}
      <View style={styles.reminderBox}>
        <Ionicons name="checkbox-outline" size={18} color={AmanahColors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={styles.reminderTitle}>Before confirming collection</Text>
          <Text style={styles.reminderText}>
            Verify the donor&apos;s 6-digit OTP at the pickup location, inspect smell, freshness, and quantity, then accept or reject with a reason.
          </Text>
        </View>
      </View>

      {/* Main Action CTA */}
      {isDonor ? (
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={onBack}
          style={styles.mainActionButton}>
          <Text style={styles.mainActionText}>Back to Home</Text>
        </TouchableOpacity>
      ) : (
        <>
          {isRejected ? (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={onBack}
              style={styles.secondaryActionButton}>
              <Text style={styles.secondaryActionButtonText}>Back to Available Rescues</Text>
            </TouchableOpacity>
          ) : rescueStatus === 'claimed' ? (
            !isOtpVerified ? (
              <View style={styles.verificationCard}>
                <View style={styles.verificationHeader}>
                  <MaterialCommunityIcons
                    name="key-variant"
                    size={18}
                    color={AmanahColors.primary}
                  />
                  <Text style={styles.verificationTitle}>Enter Pickup OTP</Text>
                </View>
                <Text style={styles.verificationHint}>
                  Ask {activeRescue.donorName} for the 6-digit OTP when you arrive at{' '}
                  {activeRescue.pickupLocation}.
                </Text>
                <TextInput
                  value={otpInput}
                  onChangeText={(text) => setOtpInput(text.replace(/[^0-9]/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="Enter 6-digit OTP (e.g. 482913)"
                  placeholderTextColor={AmanahColors.textMuted}
                  style={styles.otpInput}
                />
                <TouchableOpacity
                  activeOpacity={0.85}
                  disabled={verifyingOtp || otpInput.length !== 6}
                  onPress={handleVerifyOtp}
                  style={[
                    styles.mainActionButton,
                    (verifyingOtp || otpInput.length !== 6) && { opacity: 0.6 },
                  ]}>
                  {verifyingOtp ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <>
                      <Text style={styles.mainActionText}>Verify OTP</Text>
                      <Feather name="shield" size={16} color="#FFFFFF" />
                    </>
                  )}
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.verificationCard}>
                <View style={styles.verificationHeader}>
                  <Ionicons name="checkmark-circle" size={18} color={AmanahColors.success} />
                  <Text style={styles.verificationTitle}>OTP Verified · Inspect Food</Text>
                </View>
                <Text style={styles.verificationHint}>
                  Check freshness, smell, and packaging with the donor, then accept or reject this batch.
                </Text>

                <View style={styles.decisionRow}>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    disabled={submittingDecision}
                    onPress={handleAcceptPickup}
                    style={[styles.acceptButton, submittingDecision && { opacity: 0.6 }]}>
                    {submittingDecision && !showRejectForm ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <>
                        <Feather name="check" size={16} color="#FFFFFF" />
                        <Text style={styles.acceptButtonText}>Accept Food</Text>
                      </>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.85}
                    disabled={submittingDecision}
                    onPress={() => setShowRejectForm((prev) => !prev)}
                    style={[
                      styles.rejectOutlineButton,
                      showRejectForm && styles.rejectOutlineButtonActive,
                    ]}>
                    <Feather name="x" size={16} color="#DC2626" />
                    <Text style={styles.rejectOutlineText}>Reject Food</Text>
                  </TouchableOpacity>
                </View>

                {showRejectForm && (
                  <View style={styles.rejectForm}>
                    <Text style={styles.rejectFormLabel}>Reason for rejection</Text>
                    <View style={styles.presetsWrap}>
                      {REJECTION_PRESETS.map((preset) => (
                        <TouchableOpacity
                          key={preset}
                          activeOpacity={0.8}
                          onPress={() => setRejectionReason(preset)}
                          style={[
                            styles.presetChip,
                            rejectionReason === preset && styles.presetChipActive,
                          ]}>
                          <Text
                            style={[
                              styles.presetChipText,
                              rejectionReason === preset && styles.presetChipTextActive,
                            ]}>
                            {preset}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <TextInput
                      value={rejectionReason}
                      onChangeText={setRejectionReason}
                      multiline
                      numberOfLines={3}
                      maxLength={500}
                      placeholder="Describe the issue (e.g. sour or bad smell, expired, leaking trays)"
                      placeholderTextColor={AmanahColors.textMuted}
                      style={styles.reasonInput}
                    />

                    <TouchableOpacity
                      activeOpacity={0.85}
                      disabled={submittingDecision || rejectionReason.trim().length < 3}
                      onPress={handleConfirmReject}
                      style={[
                        styles.confirmRejectButton,
                        (submittingDecision || rejectionReason.trim().length < 3) && { opacity: 0.6 },
                      ]}>
                      {submittingDecision ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : (
                        <Text style={styles.confirmRejectText}>Submit Rejection Reason</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )
          ) : rescueStatus === 'collected' ? (
            <TouchableOpacity
              activeOpacity={0.85}
              disabled={confirmingDelivery}
              onPress={handleDelivery}
              style={[styles.mainActionButton, confirmingDelivery && { opacity: 0.6 }]}>
              {confirmingDelivery ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <Text style={styles.mainActionText}>Confirm food delivered</Text>
                  <Feather name="check-circle" size={18} color="#FFFFFF" />
                </>
              )}
            </TouchableOpacity>
          ) : (
            <View style={[styles.mainActionButton, { backgroundColor: AmanahColors.success }]}>
              <Text style={styles.mainActionText}>Rescue Complete!</Text>
              <Feather name="check-circle" size={18} color="#FFFFFF" />
            </View>
          )}

          {/* Footer Support Links */}
          <View style={styles.footerLinksRow}>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => Alert.alert('Report Issue', 'Contact Amanah courier dispatch hotline at 042-111-AMANAH')}>
              <Text style={styles.footerLink}>Report an issue</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => Alert.alert('Cancel Claim', 'If you are unable to complete this rescue, we will re-open it for nearby volunteers.', [{ text: 'Keep Reservation' }, { text: 'Release Rescue', style: 'destructive', onPress: onBack }])}>
              <Text style={styles.footerLink}>Can&apos;t collect?</Text>
            </TouchableOpacity>
          </View>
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
  titleSection: {
    marginBottom: 14,
  },
  titleHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  refreshChip: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: AmanahColors.card,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switcherRow: {
    gap: 8,
    paddingBottom: 12,
  },
  switcherChip: {
    backgroundColor: AmanahColors.card,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  switcherChipActive: {
    backgroundColor: AmanahColors.primaryLight,
    borderColor: AmanahColors.primary,
  },
  switcherChipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: AmanahColors.textSecondary,
  },
  switcherChipTextActive: {
    color: AmanahColors.primary,
    fontWeight: '700',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: AmanahColors.text,
    marginBottom: 2,
  },
  subtitle: {
    fontSize: 13,
    color: AmanahColors.textSecondary,
  },
  reservedBanner: {
    backgroundColor: AmanahColors.primary,
    borderRadius: Radius.lg,
    padding: 14,
    marginBottom: 16,
  },
  reservedTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  reservedTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  reservedSubtext: {
    fontSize: 11.5,
    color: '#D2E2D7',
    lineHeight: 16,
  },
  stepperContainer: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 18,
  },
  stepItem: {
    flex: 1,
  },
  stepBar: {
    height: 4,
    borderRadius: 2,
    marginBottom: 4,
  },
  stepBarActive: {
    backgroundColor: AmanahColors.primary,
  },
  stepBarInactive: {
    backgroundColor: AmanahColors.inputBorder,
  },
  stepText: {
    fontSize: 10.5,
  },
  stepTextActive: {
    fontWeight: '700',
    color: AmanahColors.text,
  },
  stepTextInactive: {
    fontWeight: '500',
    color: AmanahColors.textMuted,
  },
  objectiveHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  objectiveTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: AmanahColors.text,
  },
  inProgressBadge: {
    backgroundColor: AmanahColors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 3.5,
    borderRadius: Radius.full,
  },
  inProgressText: {
    fontSize: 11,
    fontWeight: '700',
    color: AmanahColors.primary,
  },
  card: {
    backgroundColor: AmanahColors.card,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    padding: 14,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 2,
  },
  cardHeaderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 8,
  },
  cardHeaderBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: AmanahColors.primary,
    letterSpacing: 0.5,
  },
  cardHeaderBadgeTextMuted: {
    fontSize: 10,
    fontWeight: '800',
    color: AmanahColors.textSecondary,
    letterSpacing: 0.5,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: AmanahColors.text,
    marginBottom: 3,
  },
  cardAddress: {
    fontSize: 12,
    color: AmanahColors.textSecondary,
  },
  cardSubAddress: {
    fontSize: 11.5,
    color: AmanahColors.textMuted,
    marginTop: 1,
    marginBottom: 8,
  },
  cardTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  cardTimeText: {
    fontSize: 12,
    fontWeight: '600',
    color: AmanahColors.amber,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: AmanahColors.cardSubtle,
    borderRadius: Radius.md,
    padding: 10,
    marginBottom: 10,
  },
  contactInfo: {
    flex: 1,
  },
  contactName: {
    fontSize: 12.5,
    fontWeight: '700',
    color: AmanahColors.text,
  },
  contactRole: {
    fontSize: 11,
    color: AmanahColors.textSecondary,
  },
  actionButtonsGroup: {
    flexDirection: 'row',
    gap: 8,
  },
  iconCircleButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: AmanahColors.card,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  directionsButton: {
    backgroundColor: AmanahColors.primaryLight,
    borderRadius: Radius.md,
    paddingVertical: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  directionsButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: AmanahColors.primary,
  },
  verifiedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: AmanahColors.primaryLight,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
    marginTop: 4,
    marginBottom: 8,
  },
  verifiedTagText: {
    fontSize: 11,
    fontWeight: '600',
    color: AmanahColors.primary,
  },
  reminderBox: {
    backgroundColor: '#EDF3EE',
    borderRadius: Radius.md,
    padding: 12,
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  reminderTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: AmanahColors.text,
    marginBottom: 2,
  },
  reminderText: {
    fontSize: 11,
    color: AmanahColors.textSecondary,
    lineHeight: 16,
  },
  mainActionButton: {
    backgroundColor: AmanahColors.primary,
    borderRadius: Radius.lg,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 12,
  },
  mainActionText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  footerLinksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
  },
  footerLink: {
    fontSize: 11.5,
    fontWeight: '600',
    color: AmanahColors.textSecondary,
  },
  rejectedBanner: {
    backgroundColor: '#B91C1C',
  },
  rejectedSubtext: {
    color: '#FEE2E2',
  },
  stepBarRejected: {
    backgroundColor: '#DC2626',
  },
  stepTextRejected: {
    fontWeight: '700',
    color: '#DC2626',
  },
  rejectedBadge: {
    backgroundColor: '#FEE2E2',
  },
  rejectedBadgeText: {
    color: '#B91C1C',
  },
  otpDonorCard: {
    backgroundColor: '#F1F8F4',
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: '#C5DEC9',
    padding: 16,
    marginBottom: 16,
    alignItems: 'center',
  },
  otpHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  otpCardLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: AmanahColors.primary,
    letterSpacing: 0.7,
  },
  otpVerifiedPill: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  otpVerifiedPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#15803D',
  },
  otpCodeLarge: {
    fontSize: 30,
    fontWeight: '800',
    color: AmanahColors.text,
    letterSpacing: 4,
    marginVertical: 4,
  },
  otpHintText: {
    fontSize: 11.5,
    color: AmanahColors.textSecondary,
    textAlign: 'center',
    lineHeight: 16,
  },
  rejectionAlertCard: {
    backgroundColor: '#FEF2F2',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: 14,
    marginBottom: 16,
  },
  rejectionAlertHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  rejectionAlertTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#B91C1C',
  },
  rejectionAlertBody: {
    fontSize: 12.5,
    color: '#7F1D1D',
    lineHeight: 18,
  },
  verificationCard: {
    backgroundColor: AmanahColors.card,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    padding: 16,
    marginBottom: 14,
  },
  verificationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 6,
  },
  verificationTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: AmanahColors.text,
  },
  verificationHint: {
    fontSize: 12,
    color: AmanahColors.textSecondary,
    lineHeight: 17,
    marginBottom: 12,
  },
  otpInput: {
    backgroundColor: AmanahColors.cardSubtle,
    borderWidth: 1,
    borderColor: AmanahColors.inputBorder,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 5,
    textAlign: 'center',
    color: AmanahColors.text,
    marginBottom: 12,
  },
  decisionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  acceptButton: {
    flex: 1,
    backgroundColor: AmanahColors.primary,
    borderRadius: Radius.lg,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  acceptButtonText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  rejectOutlineButton: {
    flex: 1,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: Radius.lg,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  rejectOutlineButtonActive: {
    backgroundColor: '#FEE2E2',
    borderColor: '#DC2626',
  },
  rejectOutlineText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#DC2626',
  },
  rejectForm: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: AmanahColors.cardBorder,
  },
  rejectFormLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: AmanahColors.text,
    marginBottom: 8,
  },
  presetsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  presetChip: {
    backgroundColor: AmanahColors.cardSubtle,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  presetChipActive: {
    backgroundColor: '#FEE2E2',
    borderColor: '#DC2626',
  },
  presetChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: AmanahColors.textSecondary,
  },
  presetChipTextActive: {
    color: '#B91C1C',
  },
  reasonInput: {
    backgroundColor: AmanahColors.cardSubtle,
    borderWidth: 1,
    borderColor: AmanahColors.inputBorder,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 74,
    textAlignVertical: 'top',
    fontSize: 13,
    color: AmanahColors.text,
    marginBottom: 12,
  },
  confirmRejectButton: {
    backgroundColor: '#DC2626',
    borderRadius: Radius.lg,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmRejectText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  secondaryActionButton: {
    backgroundColor: AmanahColors.card,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    borderRadius: Radius.lg,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  secondaryActionButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: AmanahColors.text,
  },
});
