import axios from 'axios';

export function isRequestCanceled(error) {
  return (
    axios.isCancel(error) ||
    error?.code === 'ERR_CANCELED' ||
    error?.name === 'CanceledError' ||
    error?.name === 'AbortError'
  );
}

export function extractApiError(error, fallbackMessage = 'An unexpected error occurred') {
  if (!error) {
    return { status: 0, message: fallbackMessage, fieldErrors: {} };
  }

  if (isRequestCanceled(error)) {
    return { status: 0, message: 'Request canceled', fieldErrors: {}, canceled: true };
  }

  if (error.response) {
    const { status, data } = error.response;
    const fieldErrors = {};

    if (Array.isArray(data?.errors)) {
      for (const item of data.errors) {
        if (item?.path && item?.message && !fieldErrors[item.path]) {
          fieldErrors[item.path] = item.message;
        }
      }
    }

    let message = data?.message || fallbackMessage;
    if (status === 429 && !data?.message) {
      message = 'Too many requests. Please wait a moment and try again.';
    } else if (!data?.message && status >= 500) {
      message = 'Server error occurred. Please try again.';
    }

    return { status, message, fieldErrors, canceled: false };
  }

  if (error.request) {
    return {
      status: 0,
      message: 'Unable to reach the FixFlow server. Check your connection and try again.',
      fieldErrors: {},
      canceled: false,
    };
  }

  return {
    status: 0,
    message: error.message || fallbackMessage,
    fieldErrors: {},
    canceled: false,
  };
}
