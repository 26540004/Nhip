/** "✦ Xếp bằng AI": range chooser (Hôm nay / Ngày mai / 7 ngày tới) that starts propose-plan. */
import { AppText } from '../../components/AppText';
import { Button } from '../../components/Button';
import { Sheet } from '../../components/Sheet';
import { vi } from '../../i18n/vi';
import { useStartPlan } from './useStartPlan';

export function AiPlanSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { start, busy } = useStartPlan();
  const pick = async (range: 'today' | 'tomorrow' | 'week') => {
    await start({ range });
    onClose();
  };
  return (
    <Sheet visible={visible} onClose={() => !busy && onClose()} label={vi.aiPlan.chooseRange}>
      <AppText variant="section">{vi.aiPlan.chooseRange}</AppText>
      {busy ? (
        <Button label={vi.aiPlan.working} variant="ai" loading onPress={() => undefined} />
      ) : (
        (['today', 'tomorrow', 'week'] as const).map((r) => (
          <Button key={r} label={vi.aiPlan.ranges[r]} variant={r === 'today' ? 'ai' : 'secondary'} onPress={() => void pick(r)} />
        ))
      )}
    </Sheet>
  );
}
