import test from 'node:test';
import assert from 'node:assert/strict';
import {
  searchUrl,
  isStationEarthPhoto,
  pickImage,
  captionText,
  creditFrom,
  dateWords,
  photoFromItem,
  loadStationPhotos,
} from '../stationphotos.js';

const earthPhoto = {
  data: [
    {
      nasa_id: 'iss075e0103110',
      title: 'The sun illuminating a cloudy Pacific Ocean',
      date_created: '2026-09-09T00:00:00Z',
      description:
        'iss075e0103110 (Sept. 9, 2026) --- This view from a window on the SpaceX Dragon highlights the sun illuminating a cloudy Pacific Ocean. Credit: NASA/Jessica Meir',
    },
  ],
  links: [
    { href: 'https://images-assets.nasa.gov/image/iss075e0103110/iss075e0103110~medium.jpg' },
    { href: 'https://images-assets.nasa.gov/image/iss075e0103110/iss075e0103110~thumb.jpg' },
  ],
};

test('a view of Earth from the station is kept', () => {
  assert.equal(isStationEarthPhoto(earthPhoto.data[0]), true);
  assert.ok(photoFromItem(earthPhoto));
});

test('crew portraits, insignia and hardware are not views of Earth', () => {
  const rejected = [
    { nasa_id: 'jsc2026e418942_b', title: "The official insignia for NASA's SpaceX Crew-14", date_created: '2026-07-15T00:00:00Z' },
    { nasa_id: 'iss074e0414454', title: 'ESA astronaut inserts biological research samples', date_created: '2026-03-26T00:00:00Z', description: 'iss074e0414454 --- Earth samples in the laboratory.' },
    { nasa_id: 'iss074e0301064', title: 'A pair of CubeSats is deployed', date_created: '2026-02-03T00:00:00Z', description: 'Deployed from the robotic arm above Earth.' },
  ];
  for (const data of rejected) assert.equal(isStationEarthPhoto(data), false, data.nasa_id);
});

test('a photograph with no date is not used, because the page always shows when it was taken', () => {
  assert.equal(isStationEarthPhoto({ nasa_id: 'iss075e0103110', title: 'Earth' }), false);
});

test('the caption drops the frame number and date NASA files it under', () => {
  assert.equal(
    captionText(earthPhoto.data[0].description),
    'This view from a window on the SpaceX Dragon highlights the sun illuminating a cloudy Pacific Ocean.'
  );
  assert.equal(captionText(''), '');
});

test('the photographer NASA names at the end of the caption is the credit', () => {
  assert.equal(creditFrom(earthPhoto.data[0].description), 'NASA/Jessica Meir');
  assert.equal(creditFrom('No credit line here.'), 'NASA');
  assert.equal(photoFromItem(earthPhoto).credit, 'NASA/Jessica Meir');
});

test('the date is written as a day, not as a machine timestamp', () => {
  assert.equal(dateWords('2026-09-09T00:00:00Z'), '9 September 2026');
  assert.equal(dateWords('nonsense'), null);
});

test('the largest copy that still loads on a phone is chosen, with a fallback', () => {
  assert.match(pickImage(earthPhoto.links), /~medium\.jpg$/);
  assert.match(
    pickImage([{ href: 'x~small.jpg' }, { href: 'x~thumb.jpg' }]),
    /~small\.jpg$/
  );
  assert.equal(pickImage([]), null);
});

test('the search asks for images of Earth from a given year', () => {
  const url = new URL(searchUrl('view of Earth', 2026));
  assert.equal(url.host, 'images-api.nasa.gov');
  assert.equal(url.searchParams.get('q'), 'view of Earth');
  assert.equal(url.searchParams.get('media_type'), 'image');
  assert.equal(url.searchParams.get('year_start'), '2026');
});

test('searches are merged, deduplicated and newest first', async () => {
  const older = structuredClone(earthPhoto);
  older.data[0].nasa_id = 'iss074e0556690';
  older.data[0].date_created = '2026-05-05T00:00:00Z';
  const fetchImpl = async (url) => {
    const items = url.includes('horizon') ? [older, earthPhoto] : [earthPhoto];
    return { ok: true, json: async () => ({ collection: { items } }) };
  };
  const photos = await loadStationPhotos({ fetchImpl, year: 2026, limit: 8 });
  assert.equal(photos.length, 2);
  assert.equal(photos[0].id, 'iss075e0103110');
  assert.equal(photos[1].id, 'iss074e0556690');
});

test('a search that fails is left out rather than breaking the section', async () => {
  const fetchImpl = async (url) => {
    if (url.includes('horizon')) throw new Error('offline');
    return { ok: true, json: async () => ({ collection: { items: [earthPhoto] } }) };
  };
  const photos = await loadStationPhotos({ fetchImpl, year: 2026 });
  assert.equal(photos.length, 1);
});
