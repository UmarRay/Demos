import { expect, test } from 'vitest'
import { readList } from '../src/ui/prices'

test('a supplier list is read by its first and last column', () => {
  expect(readList('N70-101,Frame,5.90\r\nGL-24;double;33,5\n\nKS-TT\t28 $\n"AB-01","x","62"')).toEqual([
    { code: 'N70-101', cost: 5.9 }, { code: 'GL-24', cost: 33.5 }, { code: 'KS-TT', cost: 28 }, { code: 'AB-01', cost: 62 },
  ])
})
test('a line without a readable cost is kept, but never priced', () => {
  expect(readList('Code;Name;Cost\nN70-101\nN70-201;-4')).toEqual([{ code: 'Code', cost: null }, { code: 'N70-101', cost: null }, { code: 'N70-201', cost: null }])
})
