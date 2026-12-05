import { Alert } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

export async function sharePontoReport(message: string) {
  const report = JSON.parse(message);
  if (report?.type !== 'DOWNLOAD_PDF') return;
  if (typeof report.filename !== 'string' || typeof report.base64 !== 'string') {
    throw new Error('Relatório inválido.');
  }

  const name = report.filename.split(/[\\/]/).pop()?.replace(/[^\p{L}\p{N} ._-]/gu, '_');
  if (!name || !/\.pdf$/i.test(name) || !FileSystem.documentDirectory) {
    throw new Error('Nome do relatório inválido.');
  }
  const base64 = report.base64.replace(/^data:application\/pdf(?:;filename=[^;]+)?;base64,/, '');
  if (!base64.startsWith('JVBERi0')) throw new Error('O arquivo não é um PDF.');

  const uri = FileSystem.documentDirectory + encodeURIComponent(name);
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Exportar relatório de ponto',
      UTI: 'com.adobe.pdf',
    });
  } else {
    Alert.alert('Download concluído', 'O PDF foi salvo no aparelho.');
  }
}
