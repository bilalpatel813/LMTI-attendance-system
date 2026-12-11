// Thin wrapper around Firebase callable functions.
// Services call `callFunction('listStudents', { ... })` instead of touching
// the SDK directly; errors are normalized to plain `Error`s with the backend
// message so existing UI error handling keeps working.

import { httpsCallable } from 'firebase/functions';
import { functions } from './firebaseConfig';

const cache = new Map();

function callableFor(name) {
  if (!cache.has(name)) {
    cache.set(name, httpsCallable(functions, name));
  }
  return cache.get(name);
}

export async function callFunction(name, data) {
  try {
    const result = await callableFor(name)(data ?? {});
    return result.data;
  } catch (err) {
    const message =
      (err && typeof err.message === 'string' && err.message) ||
      (err && err.code ? String(err.code) : '') ||
      'Request failed. Please try again.';
    const error = new Error(message);
    if (err && err.code) error.code = err.code;
    throw error;
  }
}
