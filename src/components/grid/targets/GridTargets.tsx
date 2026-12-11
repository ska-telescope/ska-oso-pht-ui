import { AlertColorTypes, DataGrid } from '@ska-telescope/ska-gui-components';
import { isLoggedIn } from '@ska-telescope/ska-login-page';
import { Box } from '@mui/material';
import EditIcon from '../../../components/icon/editIcon/editIcon';
import TrashIcon from '../../../components/icon/trashIcon/trashIcon';
import Alert from '../../alerts/standardAlert/StandardAlert';
import { useScopedTranslation } from '@/services/i18n/useScopedTranslation';
import ChartIcon from '@/components/icon/chartIcon/chartIcon';
import {
  RADIAL_MOTION_TYPE,
  REFERENCE_COORDINATE_KIND,
  TargetInput
} from '@/models/proposals/targets';

const ROW_HEIGHT = 300;

interface GridTargetsProps {
  deleteClicked?: ((target: TargetInput) => void) | null;
  editClicked?: ((target: TargetInput) => void) | null;
  chartClicked?: ((target: TargetInput) => void) | null;
  height?: number | string;
  rowClick?: Function;
  targets?: TargetInput[];
}

// A target as the grid shows it: its coordinates (none for a solar system object), and its
// velocity or redshift, whichever it has
const rowFor = (target: TargetInput) => {
  const coord = target.referenceCoordinate;
  const radialMotion = target.radialMotion;
  const [coord1, coord2] =
    coord.kind === REFERENCE_COORDINATE_KIND.ICRS
      ? [coord.raStr, coord.decStr]
      : coord.kind === REFERENCE_COORDINATE_KIND.GALACTIC
        ? [coord.l, coord.b]
        : [null, null];
  return {
    id: target.id,
    name: target.name,
    coord1,
    coord2,
    vel:
      radialMotion.type === RADIAL_MOTION_TYPE.VELOCITY
        ? `${radialMotion.velocity.value} ${radialMotion.velocity.unit}`
        : null,
    redshift: radialMotion.type === RADIAL_MOTION_TYPE.REDSHIFT ? radialMotion.redshift : null,
    target
  };
};
type TargetRow = ReturnType<typeof rowFor>;

export default function GridTargets({
  deleteClicked = null,
  editClicked = null,
  chartClicked = null,
  height = 171,
  rowClick,
  targets = []
}: GridTargetsProps) {
  const loggedIn = isLoggedIn();
  const { t } = useScopedTranslation();

  const rows = targets.map(rowFor);
  // The columns follow the first target's coordinate system
  const firstKind = targets[0]?.referenceCoordinate.kind;
  const isICRS = firstKind === REFERENCE_COORDINATE_KIND.ICRS;
  const isSSO = firstKind === REFERENCE_COORDINATE_KIND.SPECIAL;

  const coordLabels = isICRS
    ? [t('skyDirection.short.1.0'), t('skyDirection.short.2.0')]
    : [t('skyDirection.short.1.1'), t('skyDirection.short.2.1')];

  const basicColumns = [
    { field: 'name', headerName: t('name.label'), flex: 2 },
    ...(isSSO
      ? []
      : [
          {
            field: 'coord1',
            headerName: coordLabels[0],
            width: 120
          },
          {
            field: 'coord2',
            headerName: coordLabels[1],
            width: 120
          },
          {
            field: 'vel',
            headerName: t('velocity.0.label'),
            width: 160,
            disableClickEventBubbling: true
          },
          {
            field: 'redshift',
            headerName: t('velocity.1.label'),
            width: 160,
            disableClickEventBubbling: true
          }
        ])
  ];

  const colActions = [
    {
      field: 'actions',
      type: 'actions',
      headerName: t('actions.label'),
      sortable: false,
      width: 140,
      disableClickEventBubbling: true,
      renderCell: (e: { row: TargetRow }) => {
        const rec = e.row.target;
        return (
          <>
            {chartClicked !== null && (
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center'
                }}
              >
                <ChartIcon
                  onClick={() => (chartClicked ? chartClicked(rec) : null)}
                  toolTip={t('chartTarget.toolTip')}
                />
                {/* <Typography variant="caption">{t('edit.label')}</Typography> */}
              </Box>
            )}
            {editClicked !== null && (
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center'
                }}
              >
                <EditIcon
                  onClick={() => (editClicked ? editClicked(rec) : null)}
                  toolTip={t('editTarget.toolTip')}
                />
                {/* <Typography variant="caption">{t('edit.label')}</Typography> */}
              </Box>
            )}
            {deleteClicked !== null && (
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center'
                }}
              >
                <TrashIcon
                  onClick={() => (deleteClicked ? deleteClicked(rec) : null)}
                  toolTip={t('deleteTarget.toolTip')}
                />
                {/* <Typography variant="caption">{t('deleteBtn.label')}</Typography> */}
              </Box>
            )}
          </>
        );
      }
    }
  ];

  const getColumns = () =>
    deleteClicked !== null || editClicked !== null
      ? [...colActions, ...basicColumns]
      : [...basicColumns];

  return (
    <>
      {rows.length > 0 && (
        <DataGrid
          rows={rows}
          columns={getColumns()}
          height={height}
          onRowClick={rowClick}
          rowHeight={ROW_HEIGHT}
          S
          pagination={rows.length > 1} // Enable pagination only if more than 1 row // non SV
          rowsPerPageOptions={rows.length > 1 ? [100] : []}
          hideFooter={rows.length === 1}
        />
      )}
      {!rows ||
        (rows.length === 0 && (
          <Alert
            color={AlertColorTypes.Error}
            text={loggedIn ? t('targets.empty') : t('targets.loggedOut')}
            testId="helpPanelId"
          />
        ))}
    </>
  );
}
