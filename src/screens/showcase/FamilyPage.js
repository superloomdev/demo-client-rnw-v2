// Info: One family's page: every built roster row of the family in
// roster order, rendered from the catalog as a sample-state grid.
import { useLib } from '../../app-core/contexts/lib-context.js';
import Scene from '../Scene.js';
import createSafeCell from './SafeCell.js';
import { CELL_CHROME } from './cell-chrome.js';
import { getRoster } from './catalog.js';


/********************************************************************
Family page.

@param {Object} props        - React props
@param {String} props.family - Roster family name

@return {Object} - React element
*********************************************************************/
export default function FamilyPage (props) {

  // Init the container, the theme controller and the cell component once
  const Lib = useLib();
  const React = Lib.React;
  const { View, Text, ScrollView } = Lib.ReactNative;
  const ctx = Lib.ThemeContext.useThemeController();
  const R = ctx.Registry;
  const SafeCell = React.useMemo(function () {
    return createSafeCell(Lib);
  }, [Lib]);

  // Select this family's roster group
  const group = getRoster(Lib.Components.catalog).find(function (g) {
    return g.family === props.family;
  });

  // An unknown family renders a plain message, not an empty page
  if (group === undefined) {
    return React.createElement(Scene, null,
      React.createElement(Text, { testID: 'family-missing', style: { color: ctx.theme['color.text_primary'] } },
        'No family "' + props.family + '" in the roster'));
  }

  // Render one grid per built row, inside the route's own scene
  return React.createElement(Scene, null,
    React.createElement(ScrollView, {
      testID: 'family-' + props.family,
      dataSet: { family: props.family, profile: ctx.profileName, scheme: ctx.schemeName, brand: ctx.brandName || '', form: ctx.resolvedForm, adaptive: ctx.adaptive, textScale: String(ctx.textScale), dir: ctx.dir },
      contentContainerStyle: { padding: 24, gap: 16 }
    },
    React.createElement(R.Heading, { testID: 'family-title', children: props.family + ' ' + group.built + '/' + group.total }),
    group.rows.filter(function (row) {
      return row.entry !== null;
    }).map(function (row) {
      return React.createElement(View, { key: row.name, style: { gap: 8 } },
        React.createElement(Text, { testID: 'component-title-' + row.name, style: { fontSize: 16, color: ctx.theme['color.text_primary'] } }, row.name + ' - ' + row.row.tier + ', ' + row.row.platform.support),
        React.createElement(EntryGrid, { Lib: Lib, ctx: ctx, entry: row.entry, SafeCell: SafeCell }));
    })));

}


/********************************************************************
One component's grid of cells. The grid holds its own width in state and
the cells render only once it is known: a staged or capped cell never
measures before its room is fixed.

@param {Object} props          - React props
@param {Object} props.Lib      - The container
@param {Object} props.ctx      - The theme controller
@param {Object} props.entry    - Catalog entry
@param {Object} props.SafeCell - The cell component

@return {Object} - React element
*********************************************************************/
function EntryGrid (props) {

  const Lib = props.Lib;
  const React = Lib.React;
  const { View } = Lib.ReactNative;
  const [gridWidth, setGridWidth] = React.useState(0);

  // A state the sample marks `cell: false` mounts in the unit gates
  // but not the grids: its drawing escapes a cell by design
  return React.createElement(View, {
    testID: 'cell-grid',
    onLayout: function (event) {
      const width = event.nativeEvent.layout.width;
      if (width > 0 && width !== gridWidth) {
        setGridWidth(width);
      }
    },
    style: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 }
  }, gridWidth > 0 ? props.entry.sample.filter(function (state) {
    return state.cell !== false;
  }).map(function (state) {
    return React.createElement(props.SafeCell, {
      key: state.label,
      Component: props.ctx.Registry[props.entry.name],
      entry: props.entry,
      state: state,
      Registry: props.ctx.Registry,
      Host: props.ctx.Registry.OverlayHost,
      captionColor: props.ctx.theme['color.text_secondary'],
      borderColor: props.ctx.theme['color.border_subtle_01'],
      room: gridWidth - CELL_CHROME
    });
  }) : null);

}
