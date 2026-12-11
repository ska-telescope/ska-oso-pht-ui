import React from 'react';
import { Box, Grid, InputAdornment, Tooltip } from '@mui/material';
import { useFormContext, useWatch } from 'react-hook-form';
import { BorderedSection, Progress } from '@ska-telescope/ska-gui-components';
import {
  ControlledNumberField,
  ControlledSelect,
  ControlledTextField
} from '@ska-telescope/ska-gui-components/controlled';
import {
  resolveCoordinates,
  RESOLVE_ERROR_UNKNOWN,
  type ResolveError
} from '@/services/api/proposalPreparation/coordinates';
import ResolveButton from '@/components/button/Resolve/Resolve';
import {
  SKY_DIRECTION_AXIS,
  SkyDirectionAxis,
  SSO_OPTIONS,
  VELOCITY_UNITS,
  VelocityUnit,
  WRAPPER_HEIGHT,
  NOTIFICATION_DELAY_IN_SECONDS
} from '@/utils/constants';
import { useNotify } from '@/utils/notify/useNotify';
import { useScopedTranslation } from '@/services/i18n/useScopedTranslation';
import { useHelp } from '@/utils/help/useHelp';
import {
  RADIAL_MOTION_TYPE,
  RadialMotionType,
  REFERENCE_COORDINATE_KIND,
  newTarget,
  ReferenceCoordinateKind,
  type ResolvedTarget,
  TargetInput
} from '@/models/proposals/targets';
import { PointingKind } from '@/generated/models';

/** A form with targets: the entry form of one target. */
export type TargetsForm = { targets: TargetInput[] };

interface TargetViewProps {
  // The target's place in the form's targets
  index: number;
  // An existing target keeps its coordinate system
  editing?: boolean;
  showFieldPattern?: boolean;
}

const GAP = 2;

const REFERENCE_COORDINATE_OPTIONS = [
  { label: 'ICRS', value: REFERENCE_COORDINATE_KIND.ICRS },
  { label: 'Galactic', value: REFERENCE_COORDINATE_KIND.GALACTIC },
  { label: 'Solar System Object', value: REFERENCE_COORDINATE_KIND.SPECIAL }
];

// The PDM's pointing patterns, shown by their PDM names until the PHT has text for them
const FIELD_PATTERN_TYPE_OPTIONS = Object.values(PointingKind).map((kind) => ({
  label: kind,
  value: kind
}));

const VELOCITY_UNIT_OPTIONS = VELOCITY_UNITS.map((unit) => ({ label: unit, value: unit }));

// The coordinate systems' and radial motion types' numbers in the translations
const SKY_DIRECTION_TRANSLATION = {
  [REFERENCE_COORDINATE_KIND.ICRS]: 0,
  [REFERENCE_COORDINATE_KIND.GALACTIC]: 1
} as const;
const RADIAL_MOTION_TRANSLATION = {
  [RADIAL_MOTION_TYPE.VELOCITY]: 'velocity.0',
  [RADIAL_MOTION_TYPE.REDSHIFT]: 'velocity.1'
} as const;

// The coordinate inputs each coordinate system shows, by their field in the reference coordinate
type CoordinateFieldDef = {
  field: 'raStr' | 'decStr' | 'l' | 'b';
  axis: SkyDirectionAxis;
};
const ICRS_FIELDS: CoordinateFieldDef[] = [
  { field: 'raStr', axis: SKY_DIRECTION_AXIS.LONGITUDE },
  { field: 'decStr', axis: SKY_DIRECTION_AXIS.LATITUDE }
];
const GALACTIC_FIELDS: CoordinateFieldDef[] = [
  { field: 'l', axis: SKY_DIRECTION_AXIS.LONGITUDE },
  { field: 'b', axis: SKY_DIRECTION_AXIS.LATITUDE }
];

// A new radial motion of a type: none yet, in the unit given
const newRadialMotion = (
  type: RadialMotionType,
  unit: VelocityUnit = 'km / s'
): TargetInput['radialMotion'] =>
  type === RADIAL_MOTION_TYPE.VELOCITY
    ? { type, velocity: { value: 0, unit } }
    : { type, redshift: 0 };

/**
 * The fields of one of a form's targets, with the lookup of its coordinates by its name. It is
 * rendered in the target entry's form (TargetEntry).
 */
export default function TargetView({
  index,
  editing = false,
  showFieldPattern = true
}: TargetViewProps) {
  const { t } = useScopedTranslation();
  const { notifyError } = useNotify();
  const { setHelp } = useHelp();

  const entryForm = useFormContext<TargetsForm>();
  const path = `targets.${index}` as const;
  // The inputs are bound to the form themselves; these values only decide what is shown
  const entry = useWatch({ control: entryForm.control, name: path });
  const { name, referenceCoordinate, radialMotion } = entry;
  const kind = referenceCoordinate.kind;
  const isSSO = kind === REFERENCE_COORDINATE_KIND.SPECIAL;

  // The target whose coordinates are being looked up. A new target in the entry (once one is
  // added or the entry is cleared) isn't the one being looked up, so it isn't shown as loading.
  const [resolvingId, setResolvingId] = React.useState<string | null>(null);
  const resolutionLoading = resolvingId === entry.id;
  const resolveRevisionRef = React.useRef(0);

  /**
   * Invalidates any pending coordinate-resolution response so it can't overwrite newer edits when
   * it arrives - the underlying resolve request itself is not aborted. Any edit does this.
   */
  const invalidatePendingResolve = () => {
    resolveRevisionRef.current += 1;
    setResolvingId(null);
  };

  React.useEffect(() => {
    setHelp('name.help');
  }, []);

  const setTheReferenceCoordinates = (newKind: ReferenceCoordinateKind) => {
    invalidatePendingResolve();

    // A new coordinate system starts the target again, without errors, keeping only its ID, the
    // field pattern type, and the radial motion type and unit. A solar system object has its own
    // radial motion.
    if (newKind !== kind) {
      const { id, fieldPatternType, radialMotion: kept } = entryForm.getValues(path);
      const radialMotionKept =
        newKind === REFERENCE_COORDINATE_KIND.SPECIAL || kind === REFERENCE_COORDINATE_KIND.SPECIAL
          ? {}
          : {
              radialMotion: newRadialMotion(
                kept.type,
                kept.type === RADIAL_MOTION_TYPE.VELOCITY ? kept.velocity.unit : undefined
              )
            };
      entryForm.setValue(
        path,
        { ...newTarget(id, newKind), fieldPatternType, ...radialMotionKept },
        { shouldDirty: true }
      );
      entryForm.clearErrors(path);
    }
  };

  // A new type starts its value again, as velocity and redshift are not both kept
  const setTheRadialMotionType = (type: RadialMotionType) => {
    invalidatePendingResolve();
    entryForm.setValue(`${path}.radialMotion`, newRadialMotion(type), {
      shouldValidate: true,
      shouldDirty: true
    });
  };

  // A solar system object is found by its name, which is also the target's name
  const setTheSolarSystemObject = (objectName: string) => {
    invalidatePendingResolve();
    entryForm.setValue(`${path}.name`, objectName, { shouldValidate: true, shouldDirty: true });
  };

  const resolveButton = () => {
    /**
     * Shows why the name could not be resolved in an error pop-up: the backend's message when it
     * sent one, otherwise our own for the kind of failure.
     */
    const showResolveError = (response?: ResolveError) => {
      notifyError(
        response?.message ?? t('resolve.error.' + (response?.error ?? RESOLVE_ERROR_UNKNOWN)),
        NOTIFICATION_DELAY_IN_SECONDS
      );
    };

    /** Sets a value the resolve found, checking it as the inputs do. */
    const setResolved = (...[field, value]: Parameters<typeof entryForm.setValue>) =>
      entryForm.setValue(field, value, { shouldValidate: true, shouldDirty: true });

    // A response applies only to the target it was asked for, before any later edit
    const isCurrent = (requestRevision: number, requestId: string) =>
      resolveRevisionRef.current === requestRevision &&
      entryForm.getValues(`${path}.id`) === requestId;

    /**
     * Applies a coordinate-resolve response to the form, unless it's been superseded.
     */
    const processCoordinatesResults = (
      { data: resolved, ...failure }: Awaited<ReturnType<typeof resolveCoordinates>>,
      requestRevision: number,
      requestId: string
    ) => {
      if (!isCurrent(requestRevision, requestId)) {
        return;
      }
      if (!resolved) {
        showResolveError(failure as ResolveError);
        return;
      }

      invalidatePendingResolve();
      applyResolved(resolved);
    };

    /** Sets the coordinates and radial motion found by resolving the name. */
    const applyResolved = ({
      referenceCoordinate: coord,
      radialMotion: motion
    }: ResolvedTarget) => {
      if (coord.kind === REFERENCE_COORDINATE_KIND.GALACTIC) {
        setResolved(`${path}.referenceCoordinate.l`, coord.l);
        setResolved(`${path}.referenceCoordinate.b`, coord.b);
      } else {
        setResolved(`${path}.referenceCoordinate.raStr`, coord.raStr);
        setResolved(`${path}.referenceCoordinate.decStr`, coord.decStr);
      }

      if (motion.type === RADIAL_MOTION_TYPE.REDSHIFT) {
        setResolved(`${path}.radialMotion`, motion);
      } else {
        // A velocity keeps the unit already chosen, if there is one
        const unit =
          radialMotion.type === RADIAL_MOTION_TYPE.VELOCITY ? radialMotion.velocity.unit : 'km / s';
        setResolved(`${path}.radialMotion`, {
          type: RADIAL_MOTION_TYPE.VELOCITY,
          velocity: { value: motion.value, unit }
        });
      }
    };

    /**
     * Resolves the entered target name to coordinates, tracking the request's revision so a
     * later edit or resolve click can't be overwritten by an earlier, slower response.
     */
    const getCoordinates = async () => {
      if (kind === REFERENCE_COORDINATE_KIND.SPECIAL) {
        return;
      }
      const requestRevision = resolveRevisionRef.current;
      const requestId = entryForm.getValues(`${path}.id`);
      const requestName = name;

      setResolvingId(requestId);

      try {
        const response = await resolveCoordinates(requestName, kind);
        processCoordinatesResults(response, requestRevision, requestId);
      } catch {
        if (isCurrent(requestRevision, requestId)) {
          showResolveError(undefined);
        }
      } finally {
        if (resolveRevisionRef.current === requestRevision) {
          setResolvingId(null);
        }
      }
    };

    return (
      <>
        {resolutionLoading ? (
          <Progress size={20} />
        ) : (
          <ResolveButton action={() => getCoordinates()} disabled={!name || resolutionLoading} />
        )}
      </>
    );
  };

  // Required once anything is entered
  const coordinatesEntered = () => {
    switch (referenceCoordinate.kind) {
      case REFERENCE_COORDINATE_KIND.ICRS:
        return referenceCoordinate.raStr !== '' || referenceCoordinate.decStr !== '';
      case REFERENCE_COORDINATE_KIND.GALACTIC:
        return referenceCoordinate.l !== null || referenceCoordinate.b !== null;
      default:
        return false;
    }
  };
  const isRequired = () => name !== '' || coordinatesEntered();

  const wrapper = (children?: React.JSX.Element) => (
    <Box
      sx={{
        p: 0,
        pt: 1,
        height: WRAPPER_HEIGHT
      }}
    >
      {children}
    </Box>
  );

  const RADIAL_MOTION_TYPE_OPTIONS = [RADIAL_MOTION_TYPE.VELOCITY, RADIAL_MOTION_TYPE.REDSHIFT].map(
    (type) => ({ label: t(RADIAL_MOTION_TRANSLATION[type] + '.label'), value: type })
  );

  const endAdornment = (content: React.ReactNode) => ({
    input: { endAdornment: <InputAdornment position="end">{content}</InputAdornment> }
  });

  const referenceCoordinatesField = () => {
    const disabled = editing || resolutionLoading;
    return wrapper(
      <Tooltip title={disabled ? t('referenceCoordinates.tooltip') : ''}>
        <Box sx={{ pt: 1 }}>
          <ControlledSelect
            name={`${path}.referenceCoordinate.kind`}
            options={REFERENCE_COORDINATE_OPTIONS}
            required
            label={t('referenceCoordinates.label')}
            // A new coordinate system starts the entry again, so it resets the form itself
            withFormUpdate={false}
            onChange={(event) =>
              setTheReferenceCoordinates(event.target.value as ReferenceCoordinateKind)
            }
            disabled={disabled}
          />
        </Box>
      </Tooltip>
    );
  };

  const solarSystemObjectField = () =>
    wrapper(
      <Box sx={{ pt: 1 }}>
        <ControlledSelect
          name={`${path}.referenceCoordinate.name`}
          options={SSO_OPTIONS}
          required
          label={t('name.label')}
          onChange={(event) => setTheSolarSystemObject(event.target.value as string)}
        />
      </Box>
    );

  const fieldPatternTypeField = () =>
    wrapper(
      <Box sx={{ pt: 1 }}>
        <Tooltip title={t('fieldPattern.toolTip')}>
          <ControlledSelect
            name={`${path}.fieldPatternType`}
            options={FIELD_PATTERN_TYPE_OPTIONS}
            disabled
            label={t('fieldPattern.label')}
            onFocus={() => setHelp('fieldPattern.help')}
          />
        </Tooltip>
      </Box>
    );

  const nameField = () =>
    wrapper(
      <ControlledTextField
        name={`${path}.name`}
        required={isRequired()}
        label={t('name.label')}
        slotProps={!isSSO ? endAdornment(resolveButton()) : undefined}
        onChange={invalidatePendingResolve}
        onFocus={() => setHelp('name.help')}
        disabled={resolutionLoading}
      />
    );

  // The inputs for the chosen coordinate system: text for ICRS, degrees for Galactic, and none for
  // a solar system object, which is found by name
  const coordinateFields = () => {
    if (kind === REFERENCE_COORDINATE_KIND.SPECIAL) {
      return null;
    }
    const translated = SKY_DIRECTION_TRANSLATION[kind];
    const fieldProps = ({ field, axis }: CoordinateFieldDef) => ({
      name: `${path}.referenceCoordinate.${field}` as const,
      required: isRequired(),
      label: t(`skyDirection.label.${axis}.${translated}`),
      slotProps: endAdornment(t(`skyDirection.units.${axis}.${translated}`)),
      onChange: invalidatePendingResolve,
      onFocus: () => setHelp(`skyDirection.${axis}`)
    });
    switch (kind) {
      case REFERENCE_COORDINATE_KIND.ICRS:
        return ICRS_FIELDS.map((def) => (
          <Grid key={def.field} size={{ md: 12, lg: 6 }}>
            {wrapper(<ControlledTextField {...fieldProps(def)} />)}
          </Grid>
        ));
      case REFERENCE_COORDINATE_KIND.GALACTIC:
        return GALACTIC_FIELDS.map((def) => (
          <Grid key={def.field} size={{ md: 12, lg: 6 }}>
            {wrapper(<ControlledNumberField {...fieldProps(def)} />)}
          </Grid>
        ));
    }
  };

  const velocityTypeField = () =>
    wrapper(
      <ControlledSelect
        name={`${path}.radialMotion.type`}
        options={RADIAL_MOTION_TYPE_OPTIONS}
        label={t('velocityType.label')}
        // Velocity and redshift have their own fields, so a new type replaces the radial motion
        withFormUpdate={false}
        onChange={(event) => setTheRadialMotionType(event.target.value as RadialMotionType)}
        onFocus={() => setHelp('velocityType')}
      />
    );

  const radialMotionKey = RADIAL_MOTION_TRANSLATION[radialMotion.type];
  const velocityField = () =>
    wrapper(
      radialMotion.type === RADIAL_MOTION_TYPE.VELOCITY ? (
        <Grid container spacing={0.5}>
          <Grid size={9}>
            <ControlledNumberField
              name={`${path}.radialMotion.velocity.value`}
              label={t(radialMotionKey + '.label')}
              onChange={invalidatePendingResolve}
              onFocus={() => setHelp(radialMotionKey)}
            />
          </Grid>
          <Grid size={3}>
            <ControlledSelect
              name={`${path}.radialMotion.velocity.unit`}
              options={VELOCITY_UNIT_OPTIONS}
              onChange={invalidatePendingResolve}
              onFocus={() => setHelp(radialMotionKey)}
            />
          </Grid>
        </Grid>
      ) : (
        <ControlledNumberField
          name={`${path}.radialMotion.redshift`}
          label={t(radialMotionKey + '.label')}
          onChange={invalidatePendingResolve}
          onFocus={() => setHelp(radialMotionKey)}
        />
      )
    );

  const section = (title: string, content: React.ReactNode, pt = 1) => (
    <Grid sx={{ pt }}>
      <Box sx={{ pl: 10, justifyContent: 'center', alignItems: 'center', width: '90%' }}>
        <BorderedSection title={title}>{content}</BorderedSection>
      </Box>
    </Grid>
  );

  return (
    <>
      {section(t('referenceCoordinates.label'), referenceCoordinatesField(), 4)}
      {section(
        t('coordinate.label'),
        <>
          {isSSO ? solarSystemObjectField() : nameField()}
          {!isSSO && (
            <Grid
              container
              spacing={GAP}
              direction="row"
              sx={{ justifyContent: 'space-between', alignItems: 'center' }}
            >
              {coordinateFields()}
            </Grid>
          )}
        </>
      )}
      {!isSSO &&
        section(
          t('radialMotion.label'),
          <Grid
            container
            spacing={GAP}
            direction="row"
            sx={{ justifyContent: 'space-between', alignItems: 'center' }}
          >
            <Grid size={6}>{velocityTypeField()}</Grid>
            <Grid size={6}>{velocityField()}</Grid>
          </Grid>
        )}
      {showFieldPattern && section(t('fieldPattern.groupLabel'), fieldPatternTypeField())}
    </>
  );
}
