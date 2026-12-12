import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Screen } from '@/components/ui/screen';
import { StateView } from '@/components/ui/state-view';
import { DraftForm } from '@/features/contracts/components/draft-form';
import { useBackFallback } from '@/lib/navigation';

export default function EditContractScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const handleBack = useBackFallback(
    id ? { pathname: '/contracts/[id]', params: { id } } : '/(tabs)/contracts',
  );

  if (!id) {
    return (
      <Screen>
        <View className="px-5 pt-6">
          <StateView
            tone="error"
            title="Contrato no encontrado"
            description="Vuelve al listado e inténtalo de nuevo."
            actionLabel="Volver"
            onAction={handleBack}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <DraftForm
        contractId={id}
        onBack={handleBack}
        onSaved={handleBack}
      />
    </Screen>
  );
}
