import React from 'react';
import { Box } from '@mui/material';
import { getVisibilitySvg } from '@/services/api/proposalPreparation/visibility';
import { useScopedTranslation } from '@/services/i18n/useScopedTranslation';

interface VisualizationProps {
  ra: string;
  dec: string;
}

const FIELD = 'visualization.';

export default function Visualization({ ra, dec }: VisualizationProps) {
  const { t } = useScopedTranslation();
  const [plot, setPlot] = React.useState<{ ra: string; dec: string; svg: string | null } | null>(
    null
  );
  const loaded = plot?.ra === ra && plot?.dec === dec;

  React.useEffect(() => {
    let current = true; // a response for earlier coordinates is dropped
    getVisibilitySvg(ra, dec, 'LOW').then(({ data }) => {
      if (current) {
        setPlot({ ra, dec, svg: data ?? null });
      }
    });
    return () => {
      current = false;
    };
  }, [ra, dec]);

  return (
    <Box
      sx={{
        flexGrow: 1,
        minHeight: 0,
        overflow: 'auto',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      {!loaded ? (
        <Box sx={{ opacity: 0.6 }}>{t(FIELD + 'loading')}</Box>
      ) : plot.svg ? (
        <SvgAsImg svgXml={plot.svg} />
      ) : (
        <Box sx={{ opacity: 0.6 }}>{t(FIELD + 'error')}</Box>
      )}
    </Box>
  );
}

/* ----------------------------------------------------------
   Local helper component: SvgAsImg
   ---------------------------------------------------------- */

function SvgAsImg({ svgXml }: { svgXml: string }) {
  const svgEncoded = encodeURIComponent(svgXml).replace(/'/g, '%27').replace(/"/g, '%22');

  const dataUri = `data:image/svg+xml;utf8,${svgEncoded}`;

  return <img src={dataUri} alt="Visibility Plot" width="100%" />;
}
