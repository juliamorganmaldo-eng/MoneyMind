// Unit tests for the Plaid-category → MoneyMind-category mapping.
// Run from web/:   node --test tests/category-mapping.test.js

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  categoryFor, plaidPrimary, plaidDetailed, DEFAULT_CATEGORY_NAMES,
} = require('../lib/category-mapping');

test('maps groceries paths to Groceries', () => {
  assert.equal(categoryFor(['Food and Drink', 'Groceries']), 'Groceries');
  assert.equal(categoryFor(['Shops', 'Supermarkets and Groceries']), 'Groceries');
  assert.equal(categoryFor(['Shops', 'Food and Beverage Store']), 'Groceries');
});

test('gas rules win over the broader Travel/Shops rules', () => {
  assert.equal(categoryFor(['Travel', 'Gas Stations']), 'Gas');
  assert.equal(categoryFor(['Shops', 'Gas Stations']), 'Gas');
});

test('non-grocery Food and Drink falls through to Eating Out', () => {
  assert.equal(categoryFor(['Food and Drink', 'Restaurants', 'Fast Food']), 'Eating Out');
  assert.equal(categoryFor(['Food and Drink']), 'Eating Out');
});

test('non-grocery/gas Shops falls through to Shopping', () => {
  assert.equal(categoryFor(['Shops', 'Clothing and Accessories']), 'Shopping');
  assert.equal(categoryFor(['Shops']), 'Shopping');
});

test('unknown paths hit the catch-all Other', () => {
  assert.equal(categoryFor(['Service', 'Subscription']), 'Other');
  assert.equal(categoryFor(['Travel', 'Airlines']), 'Other');
});

test('matching is case-insensitive', () => {
  assert.equal(categoryFor(['food and drink', 'groceries']), 'Groceries');
  assert.equal(categoryFor(['TRAVEL', 'GAS STATIONS']), 'Gas');
});

test('empty / invalid input returns Other', () => {
  assert.equal(categoryFor([]), 'Other');
  assert.equal(categoryFor(null), 'Other');
  assert.equal(categoryFor(undefined), 'Other');
});

test('every rule target is one of the 5 default categories', () => {
  const targets = [
    categoryFor(['Food and Drink', 'Groceries']),
    categoryFor(['Travel', 'Gas Stations']),
    categoryFor(['Food and Drink']),
    categoryFor(['Shops']),
    categoryFor(['Service']),
  ];
  for (const t of targets) assert.ok(DEFAULT_CATEGORY_NAMES.includes(t), `${t} not a default`);
});

test('plaidPrimary / plaidDetailed helpers', () => {
  assert.equal(plaidPrimary(['Food and Drink', 'Restaurants']), 'Food and Drink');
  assert.equal(plaidPrimary([]), null);
  assert.equal(plaidPrimary(null), null);
  assert.equal(plaidDetailed(['Food and Drink', 'Restaurants']), 'Food and Drink → Restaurants');
  assert.equal(plaidDetailed([]), null);
});
