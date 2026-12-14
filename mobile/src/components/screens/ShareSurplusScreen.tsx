import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons, Feather } from '@expo/vector-icons';
import { AmanahColors, Radius } from '@/constants/theme';
import { useApp, RescueItem } from '@/context/AppContext';
import { createDonation, updateDonation } from '@/lib/api';

interface ShareSurplusScreenProps {
  editingDonation?: RescueItem | null;
  onBack: () => void;
  onSubmitSuccess: () => void;
}

function getDefaultDeadlineLabel(hoursAhead = 2): string {
  const future = new Date(Date.now() + hoursAhead * 60 * 60 * 1000);
  const hh = String(future.getHours()).padStart(2, '0');
  const mm = String(future.getMinutes()).padStart(2, '0');
  const isToday = future.toDateString() === new Date().toDateString();
  return `${isToday ? 'Today' : 'Tomorrow'}, ${hh}:${mm}`;
}

function parseCollectByToIso(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Handle "Today, 20:00", "Tomorrow, 09:30", or "20:00"
  const relativeMatch = trimmed.match(/^(?:(today|tomorrow)[,\s]+)?(\d{1,2}):(\d{2})(?:\s*(am|pm))?$/i);
  if (relativeMatch) {
    const dayKeyword = relativeMatch[1]?.toLowerCase();
    let hours = parseInt(relativeMatch[2], 10);
    const minutes = parseInt(relativeMatch[3], 10);
    const meridiem = relativeMatch[4]?.toLowerCase();

    if (meridiem === 'pm' && hours < 12) hours += 12;
    if (meridiem === 'am' && hours === 12) hours = 0;
    if (hours > 23 || minutes > 59) return null;

    const target = new Date();
    if (dayKeyword === 'tomorrow') {
      target.setDate(target.getDate() + 1);
    }
    target.setHours(hours, minutes, 0, 0);
    return target.toISOString();
  }

  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString();
  }

  return null;
}

export function ShareSurplusScreen({
  editingDonation,
  onBack,
  onSubmitSuccess,
}: ShareSurplusScreenProps) {
  const { refreshDonations, currentUser } = useApp();
  const isEditing = Boolean(editingDonation);

  const [title, setTitle] = useState(editingDonation?.title || '');
  const [category] = useState('Cooked meals');
  const [servings, setServings] = useState(
    editingDonation ? String(editingDonation.servings) : ''
  );
  const [location, setLocation] = useState(
    editingDonation?.pickupLocation || currentUser?.address || ''
  );
  const [preparedAt, setPreparedAt] = useState(editingDonation?.preparedTime || 'Just now');
  const [collectBy, setCollectBy] = useState(() =>
    editingDonation?.collectDeadline || getDefaultDeadlineLabel(2)
  );
  const [storage] = useState('Hot-held in covered catering warmers');
  const [notes, setNotes] = useState(editingDonation?.dietaryNotes || '');
  const [agreed, setAgreed] = useState(true);
  const [selectedImage, setSelectedImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const pickFromLibrary = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission required', 'Please allow photo library access to upload a food photo.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [16, 10],
      quality: 0.8,
    });

    if (!result.canceled && result.assets?.[0]) {
      setSelectedImage(result.assets[0]);
    }
  };

  const takePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission required', 'Please allow camera access to take a food photo.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [16, 10],
      quality: 0.8,
    });

    if (!result.canceled && result.assets?.[0]) {
      setSelectedImage(result.assets[0]);
    }
  };

  const handleChoosePhoto = () => {
    Alert.alert('Add Food Photo', 'Choose how you want to add a photo of the surplus food:', [
      { text: 'Take Photo', onPress: takePhoto },
      { text: 'Choose from Gallery', onPress: pickFromLibrary },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleSubmit = async () => {
    if (!agreed) {
      Alert.alert('Agreement required', 'Please confirm the details are accurate before submitting.');
      return;
    }
    if (!selectedImage && !isEditing) {
      Alert.alert('Food photo required', 'Please select or take a photo of the food before posting.');
      return;
    }
    if (!title.trim()) {
      Alert.alert('Title required', 'Please enter a donation title.');
      return;
    }

    const parsedAmount = parseInt(servings, 10);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      Alert.alert('Invalid servings', 'Please enter a valid positive number of servings.');
      return;
    }

    if (!location.trim()) {
      Alert.alert('Pickup location required', 'Please enter the pickup address.');
      return;
    }

    const collectByIso =
      parseCollectByToIso(collectBy) ||
      (isEditing ? editingDonation?.collectByIso || null : null);
    if (!collectByIso) {
      Alert.alert(
        'Invalid deadline',
        'Please enter a valid time (e.g. "Today, 21:30" or tap a quick deadline preset).'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      if (selectedImage) {
        const uri = selectedImage.uri;
        const ext = uri.split('.').pop()?.toLowerCase() || 'jpg';
        const fileName = selectedImage.fileName || `food_${Date.now()}.${ext}`;
        const mimeType = selectedImage.mimeType || `image/${ext === 'jpg' ? 'jpeg' : ext}`;

        formData.append('image', {
          uri,
          name: fileName,
          type: mimeType,
        } as any);
      }

      formData.append('title', title.trim());
      formData.append('amount', String(parsedAmount));
      formData.append('pickupLocation', location.trim());
      formData.append('collectBy', collectByIso);
      formData.append('notes', notes.trim());

      if (isEditing && editingDonation?.dbId) {
        await updateDonation(editingDonation.dbId, formData);
      } else {
        formData.append('status', 'available');
        await createDonation(formData);
      }

      await refreshDonations();

      Alert.alert(
        isEditing ? 'Donation Updated!' : 'Donation Posted!',
        isEditing
          ? 'Your donation details have been updated.'
          : 'Your surplus listing and photo have been uploaded and broadcast to nearby volunteers.',
        [{ text: isEditing ? 'Done' : 'View Status', onPress: onSubmitSuccess }]
      );
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        error?.message ||
        'Could not save your donation. Please try again.';
      Alert.alert('Submission Failed', message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      showsVerticalScrollIndicator={false}>
      {/* Title & Subtitle */}
      <Text style={styles.screenTitle}>
        {isEditing ? 'Edit donation' : 'Share your surplus'}
      </Text>
      <Text style={styles.screenSubtitle}>
        {isEditing
          ? 'Update the food details, pickup address, or collection deadline.'
          : 'A few details help the right people collect it in time.'}
      </Text>

      
      <View style={styles.stepperRow}>
        <View style={styles.stepBadgeActive}>
          <Text style={styles.stepBadgeText}>Food & collection</Text>
        </View>
      </View>

      {/* Food Photo Selector */}
      <View style={styles.photoContainer}>
        <Text style={styles.fieldLabel}>Food photo{isEditing ? '' : ' · required'}</Text>
        <TouchableOpacity
          accessibilityRole="button"
          activeOpacity={0.85}
          onPress={handleChoosePhoto}
          style={[
            styles.photoSelector,
            (selectedImage || editingDonation?.imageUri) && styles.photoSelectorWithImage,
          ]}>
          {selectedImage || editingDonation?.imageUri ? (
            <>
              <Image
                source={
                  selectedImage
                    ? { uri: selectedImage.uri }
                    : editingDonation?.imageUri
                }
                style={styles.photo}
                resizeMode="cover"
              />
              <View style={styles.photoChangeBadge}>
                <Feather name="camera" size={14} color="#FFFFFF" />
                <Text style={styles.photoChangeText}>
                  {selectedImage ? 'Change photo' : 'Replace current photo'}
                </Text>
              </View>
            </>
          ) : (
            <>
              <View style={styles.photoSelectorIcon}>
                <Feather name="image" size={22} color={AmanahColors.primary} />
              </View>
              <Text style={styles.photoSelectorTitle}>Add a food photo</Text>
              <Text style={styles.photoSelectorHint}>
                Take a photo or choose one from your gallery
              </Text>
              <View style={styles.photoSelectButton}>
                <Feather name="plus" size={14} color={AmanahColors.primary} />
                <Text style={styles.photoSelectButtonText}>Select image</Text>
              </View>
            </>
          )}
        </TouchableOpacity>
        {selectedImage && (
          <Text style={styles.photoStatusText}>New photo selected · ready to upload</Text>
        )}
        {isEditing && !selectedImage && (
          <Text style={styles.photoStatusText}>Your current photo will be kept unless replaced.</Text>
        )}
      </View>

      {/* Donation Title Field */}
      <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>Donation title</Text>
        <TextInput
          style={styles.textInput}
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Fresh cooked biryani"
          placeholderTextColor={AmanahColors.placeholder}
        />
      </View>

      {/* 2-column: Category and Servings */}
      <View style={styles.twoColumnRow}>
        <View style={[styles.fieldGroup, { flex: 1.4 }]}>
          <Text style={styles.fieldLabel}>Food category</Text>
          <TouchableOpacity activeOpacity={0.8} style={styles.dropdownInput}>
            <Text style={styles.dropdownValue}>{category}</Text>
            <Feather name="chevron-down" size={16} color={AmanahColors.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={[styles.fieldGroup, { flex: 1 }]}>
          <Text style={styles.fieldLabel}>Est. servings</Text>
          <TextInput
            style={styles.textInput}
            value={servings}
            onChangeText={setServings}
            keyboardType="number-pad"
            placeholder="120"
            placeholderTextColor={AmanahColors.placeholder}
          />
        </View>
      </View>

      {/* Pickup Location */}
      <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>Pickup location</Text>
        <View style={styles.inputWithIcon}>
          <TextInput
            style={[styles.textInput, styles.inputFlex]}
            value={location}
            onChangeText={setLocation}
            placeholder="Enter venue or kitchen address"
            placeholderTextColor={AmanahColors.placeholder}
          />
          <Ionicons
            name="location-outline"
            size={18}
            color={AmanahColors.textSecondary}
            style={styles.rightIcon}
          />
        </View>
      </View>

      {/* 2-column: Prepared at & Collect by */}
      <View style={styles.twoColumnRow}>
        <View style={[styles.fieldGroup, { flex: 1 }]}>
          <Text style={styles.fieldLabel}>Prepared at</Text>
          <View style={styles.inputWithIcon}>
            <TextInput
              style={[styles.textInput, styles.inputFlex]}
              value={preparedAt}
              onChangeText={setPreparedAt}
            />
            <Ionicons
              name="time-outline"
              size={16}
              color={AmanahColors.textSecondary}
              style={styles.rightIcon}
            />
          </View>
        </View>

        <View style={[styles.fieldGroup, { flex: 1 }]}>
          <Text style={styles.fieldLabel}>Collect by</Text>
          <View style={styles.inputWithIcon}>
            <TextInput
              style={[styles.textInput, styles.inputFlex]}
              value={collectBy}
              onChangeText={setCollectBy}
              placeholder="Today, 21:00"
              placeholderTextColor={AmanahColors.placeholder}
            />
            <Ionicons
              name="time-outline"
              size={16}
              color={AmanahColors.textSecondary}
              style={styles.rightIcon}
            />
          </View>
        </View>
      </View>

      {/* Quick Deadline Presets */}
      <View style={styles.presetRow}>
        {[2, 4, 6].map((hrs) => (
          <TouchableOpacity
            key={hrs}
            activeOpacity={0.8}
            onPress={() => setCollectBy(getDefaultDeadlineLabel(hrs))}
            style={styles.presetChip}>
            <Text style={styles.presetChipText}>+{hrs}h from now</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Deadline Notice */}
      <View style={styles.infoRow}>
        <Ionicons name="information-circle-outline" size={15} color={AmanahColors.amber} />
        <Text style={styles.infoText}>The listing closes at your collection deadline.</Text>
      </View>

      {/* Storage conditions */}
      <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>Storage conditions</Text>
        <TouchableOpacity activeOpacity={0.8} style={styles.dropdownInput}>
          <Text style={styles.dropdownValue}>{storage}</Text>
          <Feather name="chevron-down" size={16} color={AmanahColors.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* Handling & dietary notes */}
      <View style={styles.fieldGroup}>
        <Text style={styles.fieldLabel}>Handling & dietary notes</Text>
        <TextInput
          style={[styles.textInput, styles.textArea]}
          value={notes}
          onChangeText={setNotes}
          multiline
          numberOfLines={3}
          maxLength={255}
          placeholder="Details on food packaging, allergen notes, vehicle requirements..."
          placeholderTextColor={AmanahColors.placeholder}
        />
      </View>

      {/* Confirmation Checkbox */}
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => setAgreed(!agreed)}
        style={styles.checkboxRow}>
        <View style={[styles.checkboxBox, agreed && styles.checkboxChecked]}>
          {agreed && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
        </View>
        <Text style={styles.checkboxLabel}>
          I confirm the details are accurate and the food is suitable for donation at collection.
        </Text>
      </TouchableOpacity>

      {/* Safety Notice Box */}
      <View style={styles.safetyBox}>
        <Ionicons name="information-circle-outline" size={18} color={AmanahColors.primary} />
        <Text style={styles.safetyText}>
          Donors and receiving organizations are responsible for food condition and suitability.
          Amanah coordinates; it does not certify food safety.
        </Text>
      </View>

      {/* CTA Button */}
      <TouchableOpacity
        activeOpacity={0.85}
        disabled={isSubmitting}
        onPress={handleSubmit}
        style={[styles.submitButton, isSubmitting && { opacity: 0.7 }]}>
        {isSubmitting ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <>
            <Text style={styles.submitButtonText}>
              {isEditing ? 'Save changes' : 'Post donation'}
            </Text>
            <Feather name="arrow-right" size={18} color="#FFFFFF" />
          </>
        )}
      </TouchableOpacity>

      {/* Cancel back link */}
      <TouchableOpacity activeOpacity={0.7} onPress={onBack} disabled={isSubmitting}>
        <Text style={styles.cancelText}>Cancel & go back</Text>
      </TouchableOpacity>

      {/* Footer restriction */}
      <Text style={styles.subtextFooter}>
        Only suitable volunteers and verified partners can claim.
      </Text>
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
  screenTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: AmanahColors.text,
    marginBottom: 4,
  },
  screenSubtitle: {
    fontSize: 13,
    color: AmanahColors.textSecondary,
    marginBottom: 14,
    lineHeight: 18,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  stepBadgeActive: {
    backgroundColor: AmanahColors.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  stepBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: AmanahColors.primary,
  },
  nextStepText: {
    fontSize: 11,
    color: AmanahColors.textMuted,
    fontWeight: '500',
  },
  photoContainer: {
    marginBottom: 18,
  },
  photoSelector: {
    minHeight: 168,
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: AmanahColors.inputBorder,
    backgroundColor: AmanahColors.card,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
    overflow: 'hidden',
  },
  photoSelectorWithImage: {
    borderStyle: 'solid',
    borderWidth: 0,
    padding: 0,
  },
  photo: {
    width: '100%',
    height: 180,
    borderRadius: Radius.lg,
  },
  photoSelectorIcon: {
    width: 46,
    height: 46,
    borderRadius: Radius.full,
    backgroundColor: AmanahColors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  photoSelectorTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: AmanahColors.text,
  },
  photoSelectorHint: {
    fontSize: 11.5,
    color: AmanahColors.textSecondary,
    marginTop: 4,
  },
  photoSelectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: AmanahColors.primaryLight,
  },
  photoSelectButtonText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: AmanahColors.primary,
  },
  photoChangeBadge: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  photoChangeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  photoStatusText: {
    fontSize: 11,
    color: AmanahColors.textSecondary,
    marginTop: 6,
    paddingHorizontal: 2,
  },
  fieldGroup: {
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: AmanahColors.text,
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: AmanahColors.card,
    borderWidth: 1,
    borderColor: AmanahColors.inputBorder,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13,
    color: AmanahColors.text,
  },
  twoColumnRow: {
    flexDirection: 'row',
    gap: 12,
  },
  dropdownInput: {
    backgroundColor: AmanahColors.card,
    borderWidth: 1,
    borderColor: AmanahColors.inputBorder,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dropdownValue: {
    fontSize: 13,
    color: AmanahColors.text,
    fontWeight: '500',
  },
  inputWithIcon: {
    position: 'relative',
    justifyContent: 'center',
  },
  inputFlex: {
    paddingRight: 38,
  },
  rightIcon: {
    position: 'absolute',
    right: 12,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: -6,
    marginBottom: 12,
  },
  presetChip: {
    backgroundColor: AmanahColors.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  presetChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: AmanahColors.primary,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 14,
  },
  infoText: {
    fontSize: 11,
    color: AmanahColors.amber,
    fontWeight: '500',
  },
  textArea: {
    minHeight: 70,
    textAlignVertical: 'top',
    lineHeight: 18,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginVertical: 10,
  },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: AmanahColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxChecked: {
    backgroundColor: AmanahColors.primary,
  },
  checkboxLabel: {
    flex: 1,
    fontSize: 12,
    color: AmanahColors.text,
    lineHeight: 17,
  },
  safetyBox: {
    backgroundColor: '#E7EFEA',
    borderRadius: Radius.md,
    padding: 12,
    flexDirection: 'row',
    gap: 10,
    marginVertical: 12,
  },
  safetyText: {
    flex: 1,
    fontSize: 11,
    color: AmanahColors.textSecondary,
    lineHeight: 16,
  },
  submitButton: {
    backgroundColor: AmanahColors.primary,
    borderRadius: Radius.lg,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
    marginBottom: 8,
  },
  submitButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  cancelText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: AmanahColors.textSecondary,
    textAlign: 'center',
    marginBottom: 10,
  },
  subtextFooter: {
    fontSize: 11,
    color: AmanahColors.textMuted,
    textAlign: 'center',
  },
});
