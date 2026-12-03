import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons, Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { AmanahColors, Radius } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { updateProfile } from '@/lib/api';

export function ProfileScreen() {
  const { role, setRole, logout, currentUser, updateCurrentUser } = useApp();

  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(currentUser?.name || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [address, setAddress] = useState(currentUser?.address || '');
  const [isSaving, setIsSaving] = useState(false);

  const openEditor = () => {
    setName(currentUser?.name || '');
    setPhone(currentUser?.phone || '');
    setAddress(currentUser?.address || '');
    setIsEditing(true);
  };

  const handleSaveProfile = async () => {
    if (!name.trim()) {
      Alert.alert('Name required', 'Please enter your name.');
      return;
    }
    if (!phone.trim()) {
      Alert.alert('Phone required', 'Please enter your phone number.');
      return;
    }
    if (!address.trim()) {
      Alert.alert('Address required', 'Please enter your address.');
      return;
    }

    setIsSaving(true);
    try {
      const res = await updateProfile({
        name: name.trim(),
        phone: phone.trim(),
        address: address.trim(),
      });
      if (res?.user) {
        await updateCurrentUser(res.user);
      }
      setIsEditing(false);
      Alert.alert('Profile Updated', 'Your profile details have been saved.');
    } catch (error: any) {
      const msg =
        error?.response?.data?.message ||
        error?.message ||
        'Could not update profile. Please try again.';
      Alert.alert('Update Failed', msg);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      showsVerticalScrollIndicator={false}>
      {/* Profile Card */}
      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarInitials}>
            {currentUser?.name
              ? currentUser.name
                  .split(' ')
                  .map((n: string) => n[0])
                  .join('')
                  .substring(0, 2)
                  .toUpperCase()
              : 'AU'}
          </Text>
        </View>
        <Text style={styles.profileName}>{currentUser?.name || 'Amanah User'}</Text>
        <Text style={styles.profileAffiliation}>
          {currentUser?.email ||
            currentUser?.phone ||
            (role === 'donor' ? 'Food Donor' : 'Volunteer Courier')}
        </Text>

        {currentUser?.phone && (
          <Text style={styles.profileMeta}>{currentUser.phone}</Text>
        )}
        {currentUser?.address && (
          <Text style={styles.profileMeta}>{currentUser.address}</Text>
        )}

        <View style={styles.profileActionsRow}>
          <View style={styles.verifiedBadge}>
            <Ionicons name="shield-checkmark" size={13} color={AmanahColors.primary} />
            <Text style={styles.verifiedBadgeText}>Verified Identity</Text>
          </View>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => (isEditing ? setIsEditing(false) : openEditor())}
            style={styles.editProfileChip}>
            <Feather name="edit-3" size={13} color={AmanahColors.primary} />
            <Text style={styles.editProfileChipText}>
              {isEditing ? 'Close editor' : 'Edit profile'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Edit Profile Form */}
      {isEditing && (
        <View style={styles.editCard}>
          <Text style={styles.editCardTitle}>Edit Profile Details</Text>

          <Text style={styles.fieldLabel}>Full Name / Organization</Text>
          <TextInput
            style={styles.textInput}
            value={name}
            onChangeText={setName}
            placeholder="Your name or organization"
            placeholderTextColor={AmanahColors.placeholder}
          />

          <Text style={styles.fieldLabel}>Phone Number</Text>
          <TextInput
            style={styles.textInput}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            placeholder="03XX XXXXXXX"
            placeholderTextColor={AmanahColors.placeholder}
          />

          <Text style={styles.fieldLabel}>Default Address / Pickup Location</Text>
          <TextInput
            style={styles.textInput}
            value={address}
            onChangeText={setAddress}
            placeholder="Street, area, Lahore"
            placeholderTextColor={AmanahColors.placeholder}
          />

          <View style={styles.editButtonsRow}>
            <TouchableOpacity
              activeOpacity={0.8}
              disabled={isSaving}
              onPress={() => {
                setName(currentUser?.name || '');
                setPhone(currentUser?.phone || '');
                setAddress(currentUser?.address || '');
                setIsEditing(false);
              }}
              style={styles.cancelButton}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              disabled={isSaving}
              onPress={handleSaveProfile}
              style={[styles.saveButton, isSaving && { opacity: 0.7 }]}>
              {isSaving ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.saveButtonText}>Save changes</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Role Switcher */}
      <View style={styles.roleSwitchCard}>
        <Text style={styles.switchTitle}>Switch Perspective</Text>
        <Text style={styles.switchDesc}>
          Experience the Amanah platform as a food donor or volunteer rescue courier.
        </Text>

        <View style={styles.switchButtonGroup}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setRole('donor')}
            style={[
              styles.switchOption,
              role === 'donor' && styles.switchOptionActive,
            ]}>
            <MaterialCommunityIcons
              name="silverware-fork-knife"
              size={16}
              color={role === 'donor' ? '#FFFFFF' : AmanahColors.textSecondary}
            />
            <Text
              style={[
                styles.switchOptionText,
                role === 'donor' && styles.switchOptionTextActive,
              ]}>
              Donor Mode
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setRole('volunteer')}
            style={[
              styles.switchOption,
              role === 'volunteer' && styles.switchOptionActive,
            ]}>
            <MaterialCommunityIcons
              name="bike-fast"
              size={16}
              color={role === 'volunteer' ? '#FFFFFF' : AmanahColors.textSecondary}
            />
            <Text
              style={[
                styles.switchOptionText,
                role === 'volunteer' && styles.switchOptionTextActive,
              ]}>
              Volunteer Mode
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Settings list */}
      <View style={styles.menuGroup}>
        <TouchableOpacity
          style={styles.menuItem}
          onPress={openEditor}>
          <Ionicons name="person-outline" size={18} color={AmanahColors.text} />
          <Text style={styles.menuLabel}>Update Account Details</Text>
          <Feather name="chevron-right" size={16} color={AmanahColors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.menuItem}
          onPress={() =>
            Alert.alert('Saved Address', currentUser?.address || 'No saved address yet')
          }>
          <Ionicons name="location-outline" size={18} color={AmanahColors.text} />
          <Text style={styles.menuLabel}>Saved Locations</Text>
          <Feather name="chevron-right" size={16} color={AmanahColors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.menuItem}
          onPress={() =>
            Alert.alert('Notifications', 'Push alerts enabled for rescues within 5 km.')
          }>
          <Ionicons name="notifications-outline" size={18} color={AmanahColors.text} />
          <Text style={styles.menuLabel}>Notifications & Alerts</Text>
          <Feather name="chevron-right" size={16} color={AmanahColors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.menuItem}
          onPress={() =>
            Alert.alert(
              'Food Safety Charter',
              'Amanah follows Punjab Food Authority surplus handling guidelines.'
            )
          }>
          <Ionicons name="document-text-outline" size={18} color={AmanahColors.text} />
          <Text style={styles.menuLabel}>Food Safety Guidelines</Text>
          <Feather name="chevron-right" size={16} color={AmanahColors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.menuItem}
          onPress={() =>
            Alert.alert('Help & Dispatch', 'Call 24/7 volunteer hotline at 042-111-AMANAH')
          }>
          <Ionicons name="help-circle-outline" size={18} color={AmanahColors.text} />
          <Text style={styles.menuLabel}>Help & Courier Support</Text>
          <Feather name="chevron-right" size={16} color={AmanahColors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.menuItem}
          onPress={() => {
            Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Sign Out', style: 'destructive', onPress: () => logout() },
            ]);
          }}>
          <Ionicons name="log-out-outline" size={18} color="#DC2626" />
          <Text style={[styles.menuLabel, { color: '#DC2626' }]}>Sign Out</Text>
          <Feather name="chevron-right" size={16} color="#DC2626" />
        </TouchableOpacity>
      </View>

      <Text style={styles.versionText}>Amanah v1.0.0 · Lahore, Pakistan</Text>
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
  profileCard: {
    backgroundColor: AmanahColors.card,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    padding: 20,
    alignItems: 'center',
    marginBottom: 16,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: AmanahColors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  avatarInitials: {
    fontSize: 20,
    fontWeight: '800',
    color: AmanahColors.primary,
  },
  profileName: {
    fontSize: 18,
    fontWeight: '800',
    color: AmanahColors.text,
  },
  profileAffiliation: {
    fontSize: 12,
    color: AmanahColors.textSecondary,
    marginTop: 3,
    textAlign: 'center',
  },
  profileMeta: {
    fontSize: 11.5,
    color: AmanahColors.textMuted,
    marginTop: 2,
    textAlign: 'center',
  },
  profileActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: AmanahColors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  verifiedBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: AmanahColors.primary,
  },
  editProfileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: AmanahColors.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  editProfileChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: AmanahColors.primary,
  },
  editCard: {
    backgroundColor: AmanahColors.card,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    padding: 16,
    marginBottom: 16,
  },
  editCardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: AmanahColors.text,
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: AmanahColors.text,
    marginBottom: 5,
  },
  textInput: {
    backgroundColor: AmanahColors.background,
    borderWidth: 1,
    borderColor: AmanahColors.inputBorder,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: AmanahColors.text,
    marginBottom: 12,
  },
  editButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: AmanahColors.cardSubtle,
    borderRadius: Radius.md,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: AmanahColors.textSecondary,
  },
  saveButton: {
    flex: 1,
    backgroundColor: AmanahColors.primary,
    borderRadius: Radius.md,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  roleSwitchCard: {
    backgroundColor: AmanahColors.card,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    padding: 16,
    marginBottom: 18,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: AmanahColors.text,
  },
  switchDesc: {
    fontSize: 11.5,
    color: AmanahColors.textSecondary,
    marginTop: 2,
    marginBottom: 12,
  },
  switchButtonGroup: {
    flexDirection: 'row',
    gap: 10,
  },
  switchOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: Radius.md,
    backgroundColor: AmanahColors.cardSubtle,
  },
  switchOptionActive: {
    backgroundColor: AmanahColors.primary,
  },
  switchOptionText: {
    fontSize: 12,
    fontWeight: '600',
    color: AmanahColors.textSecondary,
  },
  switchOptionTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  menuGroup: {
    backgroundColor: AmanahColors.card,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    marginBottom: 20,
    overflow: 'hidden',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: AmanahColors.cardBorder,
  },
  menuLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: AmanahColors.text,
    marginLeft: 12,
  },
  versionText: {
    fontSize: 11,
    color: AmanahColors.textMuted,
    textAlign: 'center',
  },
});
