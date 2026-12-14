import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { Ionicons, Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { AmanahColors, Radius } from '@/constants/theme';
import { useApp } from '@/context/AppContext';

export function ImpactScreen() {
  const { role, myDonations, currentUser } = useApp();
  const relevantList = myDonations.filter((item) => item.status !== 'rejected');
  const totalMeals = relevantList.reduce((sum, item) => sum + (item.servings || 0), 0);
  const co2Kg = Math.round(totalMeals * 0.42);
  const orgName = currentUser?.organizationName || currentUser?.name || 'Your Organization';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      showsVerticalScrollIndicator={false}>
      <Text style={styles.title}>Your Community Impact</Text>
      <Text style={styles.subtitle}>
        Every portion moved brings dignity and stops landfill waste in Lahore.
      </Text>

      {/* Main KPI */}
      <View style={styles.kpiCard}>
        <MaterialCommunityIcons name="heart-pulse" size={32} color="#FFFFFF" />
        <Text style={styles.kpiNumber}>{totalMeals}</Text>
        <Text style={styles.kpiLabel}>Meals shared with families</Text>
        <Text style={styles.kpiSub}>100% verified through local welfare kitchens</Text>
      </View>

      {/* Secondary Metrics */}
      <View style={styles.metricsRow}>
        <View style={styles.metricCard}>
          <Ionicons name="leaf-outline" size={20} color={AmanahColors.primary} />
          <Text style={styles.metricValue}>{co2Kg} kg</Text>
          <Text style={styles.metricLabel}>CO2 Emissions Prevented</Text>
        </View>

        <View style={styles.metricCard}>
          <Feather name="award" size={20} color={AmanahColors.amber} />
          <Text style={styles.metricValue}>{relevantList.length}</Text>
          <Text style={styles.metricLabel}>
            {role === 'donor' ? 'Donations Posted' : 'Rescues Claimed'}
          </Text>
        </View>
      </View>

      {/* Organization Summary */}
      <Text style={styles.sectionTitle}>
        {role === 'donor' ? 'Your Contribution Account' : 'Distributing Organization'}
      </Text>

      <View style={styles.partnerItem}>
        <View style={styles.partnerIcon}>
          <MaterialCommunityIcons name="home-heart" size={18} color={AmanahColors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.partnerName}>{orgName}</Text>
          <Text style={styles.partnerDetail}>
            {totalMeals} meals across {relevantList.length}{' '}
            {relevantList.length === 1 ? 'listing' : 'listings'}
          </Text>
        </View>
        <Ionicons name="checkmark-circle" size={16} color={AmanahColors.success} />
      </View>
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
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: AmanahColors.text,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    color: AmanahColors.textSecondary,
    marginBottom: 16,
    lineHeight: 18,
  },
  kpiCard: {
    backgroundColor: AmanahColors.primary,
    borderRadius: Radius.xl,
    padding: 20,
    alignItems: 'center',
    marginBottom: 16,
  },
  kpiNumber: {
    fontSize: 42,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 6,
  },
  kpiLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#E0EDE6',
    marginTop: 2,
  },
  kpiSub: {
    fontSize: 11,
    color: '#B5D3C2',
    marginTop: 4,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  metricCard: {
    flex: 1,
    backgroundColor: AmanahColors.card,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    padding: 14,
  },
  metricValue: {
    fontSize: 18,
    fontWeight: '800',
    color: AmanahColors.text,
    marginTop: 6,
  },
  metricLabel: {
    fontSize: 11,
    color: AmanahColors.textSecondary,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: AmanahColors.text,
    marginBottom: 10,
  },
  partnerItem: {
    backgroundColor: AmanahColors.card,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: AmanahColors.cardBorder,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
  },
  partnerIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: AmanahColors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  partnerName: {
    fontSize: 13,
    fontWeight: '700',
    color: AmanahColors.text,
  },
  partnerDetail: {
    fontSize: 11,
    color: AmanahColors.textSecondary,
    marginTop: 1,
  },
});
