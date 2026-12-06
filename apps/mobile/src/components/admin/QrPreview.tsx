import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { QR_MARGIN, qrRuns, qrSize } from '../../lib/qr';
import { colors } from '../../theme';

/**
 * The code drawn with plain views, so the same preview works on the web and on a phone. It is
 * the same modules, level and quiet zone as the exported file.
 */
export function QrPreview({ url, side = 220 }: { url: string; side?: number }) {
  const { runs, unit } = useMemo(() => {
    const modules = qrSize(url) + QR_MARGIN * 2;
    return { runs: qrRuns(url), unit: side / modules };
  }, [url, side]);
  return (
    <View
      style={[styles.box, { width: side, height: side }]}
      accessibilityRole='image'
      accessibilityLabel='Aperçu du QR code'
      testID='qr-preview'
    >
      {runs.map(({ row, col, length }) => (
        <View
          key={`${row}-${col}`}
          style={[
            styles.run,
            {
              left: (col + QR_MARGIN) * unit,
              top: (row + QR_MARGIN) * unit,
              width: length * unit,
              height: unit,
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.ivory, borderRadius: 12, overflow: 'hidden' },
  run: { position: 'absolute', backgroundColor: colors.canvas },
});
