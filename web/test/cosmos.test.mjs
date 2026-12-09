import test from 'node:test';
import assert from 'node:assert/strict';

import { regionFor, regionPhrase } from '../cosmos.js';

const cases = [
  [12.97, 77.59, 'Asia'],            // Bengaluru
  [39.0, -98.0, 'North America'],    // Kansas, used to come out as ocean
  [48.85, 2.35, 'Europe'],           // Paris
  [-1.29, 36.82, 'Africa'],          // Nairobi
  [-33.87, 151.21, 'Australia'],     // Sydney
  [-15.79, -47.88, 'South America'], // Brasilia
  [0.0, -150.0, 'Pacific Ocean'],
  [-70.0, 100.0, 'Antarctica'],
];

for (const [latitude, longitude, expected] of cases) {
  test(`region at ${latitude}, ${longitude} is ${expected}`, () => {
    assert.equal(regionFor(latitude, longitude).name, expected);
  });
}

test('oceans keep the definite article and land does not', () => {
  assert.equal(regionPhrase(regionFor(0, -150)), 'the Pacific Ocean');
  assert.equal(regionPhrase(regionFor(12.97, 77.59)), 'Asia');
});

// The boxes are coarse on purpose. 0, 0 is open water in the Gulf of Guinea
// but sits inside the Africa box, and the same is true in the Python version.
test('the boxes are coarse, and that is documented', () => {
  assert.equal(regionFor(0, 0).name, 'Africa');
});
