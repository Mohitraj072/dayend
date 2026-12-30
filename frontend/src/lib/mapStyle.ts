import type { StyleSpecification } from 'maplibre-gl'

/** OpenFreeMap serves OpenStreetMap data for free, with no account or key. */
const TILES = 'https://tiles.openfreemap.org'

const width = (small: number, large: number) =>
  ['interpolate', ['exponential', 1.5], ['zoom'], 10, small, 17, large] as unknown as number
const name = ['coalesce', ['get', 'name:en'], ['get', 'name']] as unknown as string

/** A quiet map in DayEnd's colours, so the yellow prices are what you see first. */
export const mapStyle: StyleSpecification = {
  version: 8,
  glyphs: `${TILES}/fonts/{fontstack}/{range}.pbf`,
  sources: { map: { type: 'vector', url: `${TILES}/planet` } },
  layers: [
    { id: 'land', type: 'background', paint: { 'background-color': '#f7f3f6' } },
    { id: 'green', type: 'fill', source: 'map', 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['wood', 'grass']]], paint: { 'fill-color': '#dfead9' } },
    { id: 'park', type: 'fill', source: 'map', 'source-layer': 'park', paint: { 'fill-color': '#d6e6d0' } },
    { id: 'water', type: 'fill', source: 'map', 'source-layer': 'water', paint: { 'fill-color': '#c9dcea' } },
    { id: 'building', type: 'fill', source: 'map', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': '#ebe2e8' } },
    {
      id: 'small-road', type: 'line', source: 'map', 'source-layer': 'transportation', minzoom: 12,
      filter: ['in', ['get', 'class'], ['literal', ['minor', 'service', 'tertiary']]],
      layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': width(0.5, 11) },
    },
    {
      id: 'big-road', type: 'line', source: 'map', 'source-layer': 'transportation',
      filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary']]],
      layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#dccbd6', 'line-width': width(1.2, 18) },
    },
    {
      id: 'rail', type: 'line', source: 'map', 'source-layer': 'transportation', minzoom: 11,
      filter: ['in', ['get', 'class'], ['literal', ['rail', 'transit']]],
      paint: { 'line-color': '#bfa9b8', 'line-width': 1, 'line-dasharray': [4, 3] },
    },
    {
      id: 'road-name', type: 'symbol', source: 'map', 'source-layer': 'transportation_name', minzoom: 14,
      layout: { 'symbol-placement': 'line', 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': 12 },
      paint: { 'text-color': '#6d5766', 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 },
    },
    {
      id: 'place-name', type: 'symbol', source: 'map', 'source-layer': 'place',
      filter: ['in', ['get', 'class'], ['literal', ['city', 'town', 'suburb', 'village', 'neighbourhood', 'quarter']]],
      layout: {
        'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-max-width': 7,
        'text-size': ['match', ['get', 'class'], 'city', 18, 'town', 15, 13],
        'symbol-sort-key': ['coalesce', ['get', 'rank'], 99],
      },
      paint: { 'text-color': '#4a2140', 'text-halo-color': '#f7f3f6', 'text-halo-width': 1.5 },
    },
  ],
}
