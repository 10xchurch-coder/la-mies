// Tapa de un plan de lectura, como en las apps de Biblia: la foto con el nombre del plan encima.
import React from 'react';
import { ImageBackground, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { PLAN_IMAGES } from '@/lib/planImages';
import type { PlanId } from '@/lib/biblePlan';
import { tx } from '@/lib/i18n';

export function PlanCover({ id, title, days, height = 150, radius = 0 }: { id: PlanId; title: string; days: number; height?: number; radius?: number }) {
  return (
    <ImageBackground source={PLAN_IMAGES[id]} resizeMode="cover" style={{ width: '100%', height }} imageStyle={{ borderRadius: radius }} accessibilityIgnoresInvertColors>
      <LinearGradient colors={['rgba(0,0,0,0.05)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0.7)']} style={{ flex: 1, borderRadius: radius, padding: 14, justifyContent: 'space-between' }}>
        <View style={{ alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>{days === 1 ? tx('1 día') : tx('{n} días', { n: days })}</Text>
        </View>
        <Text
          style={{ color: '#FFFFFF', fontSize: 24, fontWeight: '900', letterSpacing: -0.5, lineHeight: 28, textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 1 } }}
          numberOfLines={2}
        >
          {title}
        </Text>
      </LinearGradient>
    </ImageBackground>
  );
}
