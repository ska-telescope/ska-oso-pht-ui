import React from 'react';
import { Grid, Typography } from '@mui/material';
import { useFormContext } from 'react-hook-form';
import { FileUpload, FileUploadStatus } from '@ska-telescope/ska-gui-components';
import Papa from 'papaparse';
import { ProposalType } from '@/models/proposals/proposal';
import { UPLOAD_MAX_WIDTH_CSV, NOTIFICATION_DELAY_IN_SECONDS } from '../../../../utils/constants';
import {
  getUniqueTargetSchema,
  newTarget,
  REFERENCE_COORDINATE_KIND,
  ReferenceCoordinateKind,
  TargetInput
} from '@/models/proposals/targets';
import { useNotify } from '@/utils/notify/useNotify';
import { useScopedTranslation } from '@/services/i18n/useScopedTranslation';
import { useHelp } from '@/utils/help/useHelp';
import { generateTargetId } from '@utils/helpers.ts';

interface TargetFileImportProps {
  referenceCoordinateType: ReferenceCoordinateKind;
}

// A row of the file, by its header. A value missing from a row is undefined.
type CsvRow = { name?: string; ra?: string; dec?: string; longitude?: string; latitude?: string };

// A coordinate left empty is null, so the schema finds it missing rather than 0
const numberOrNull = (text?: string) => (text?.trim() ? Number(text) : null);

export default function TargetFileImport({ referenceCoordinateType }: TargetFileImportProps) {
  const { t } = useScopedTranslation();
  const { notifyError, notifySuccess } = useNotify();

  const form = useFormContext<ProposalType>();
  const { setHelp } = useHelp();
  const [uploadButtonStatus, setUploadButtonStatus] = React.useState(null);

  React.useEffect(() => {
    setHelp('targetImport.help');
  }, []);

  // A new target's defaults, with the row's name and coordinates
  const galacticTarget = (row: CsvRow): TargetInput => ({
    ...newTarget(generateTargetId(), REFERENCE_COORDINATE_KIND.GALACTIC),
    name: row.name ?? '',
    referenceCoordinate: {
      kind: REFERENCE_COORDINATE_KIND.GALACTIC,
      l: numberOrNull(row.longitude),
      b: numberOrNull(row.latitude)
    }
  });

  const icrsTarget = (row: CsvRow): TargetInput => ({
    ...newTarget(generateTargetId(), REFERENCE_COORDINATE_KIND.ICRS),
    name: row.name ?? '',
    referenceCoordinate: {
      kind: REFERENCE_COORDINATE_KIND.ICRS,
      raStr: row.ra ?? '',
      decStr: row.dec ?? ''
    }
  });

  const isSameHeader = (header1: any, header2: string[]) => {
    return JSON.stringify(header1) === JSON.stringify(header2);
  };

  const validateUploadCsv = async (theFile: any) => {
    const validEquatorialCsvHeader = ['name', 'ra', 'dec'];
    const validGalacticCsvHeader = ['name', 'longitude', 'latitude'];

    if (theFile) {
      Papa.parse(theFile, {
        header: true,
        skipEmptyLines: true,
        complete: (result: { meta: { fields?: any }; data: CsvRow[] }) => {
          setUploadButtonStatus(FileUploadStatus.PENDING);
          try {
            const isICRS = referenceCoordinateType === REFERENCE_COORDINATE_KIND.ICRS;
            if (isICRS && !isSameHeader(result.meta.fields, validEquatorialCsvHeader))
              throw t('uploadCsvBtn.uploadErrorEquatorialNotValidMsg');
            if (!isICRS && !isSameHeader(result.meta.fields, validGalacticCsvHeader))
              throw t('uploadCsvBtn.uploadErrorGalacticNotValidMsg');

            const existing = form.getValues('targets') ?? [];
            const imported: TargetInput[] = [];
            const invalidLines: number[] = [];
            result.data.forEach((row, index) => {
              const parsed = getUniqueTargetSchema([...existing, ...imported]).safeParse(
                isICRS ? icrsTarget(row) : galacticTarget(row)
              );
              if (parsed.success) {
                imported.push(parsed.data);
              } else {
                invalidLines.push(index + 2);
              }
            });

            form.setValue('targets', [...existing, ...imported]);
            if (invalidLines.length > 0)
              throw t('uploadCsvBtn.uploadErrorPartialMsg', { lines: invalidLines.join(', ') });
            setUploadButtonStatus(FileUploadStatus.OK);
            notifySuccess(t('uploadCsvBtn.uploadSuccessMsg'), NOTIFICATION_DELAY_IN_SECONDS);
          } catch (e) {
            notifyError(e as string, NOTIFICATION_DELAY_IN_SECONDS);
            setUploadButtonStatus(FileUploadStatus.ERROR);
          }
        },
        error: (error: Error) => {
          setUploadButtonStatus(FileUploadStatus.ERROR);
          notifyError(
            t('uploadCsvBtn.uploadErrorUnknownParserMsg') + error,
            NOTIFICATION_DELAY_IN_SECONDS
          );
        }
      });
    }
  };

  return (
    <Grid
      spacing={1}
      container
      direction="row"
      sx={{
        p: 1,
        alignItems: 'flex-start',
        justifyContent: 'space-around'
      }}
    >
      <Grid
        size={{ xs: 11 }}
        sx={{
          pt: 2
        }}
      >
        <Typography>{t('importFromFile.descriptionTarget')}</Typography>
      </Grid>
      <Grid size={{ xs: 7 }}>
        <FileUpload
          chooseToolTip={t('pdfUpload.science.tooltip.choose')}
          clearToolTip={t('clearBtn.tooltip')}
          dropzone
          dropzoneAccepted={{
            'application/csv': ['.csv']
          }}
          dropzoneIcons={false}
          dropzonePrompt={t('dropzone.prompt')}
          dropzonePreview={false}
          direction="row"
          maxFileWidth={UPLOAD_MAX_WIDTH_CSV}
          testId="csvUpload"
          uploadFunction={validateUploadCsv}
          uploadToolTip={t('pdfUpload.science.tooltip.upload')}
          status={uploadButtonStatus}
        />
      </Grid>
    </Grid>
  );
}
