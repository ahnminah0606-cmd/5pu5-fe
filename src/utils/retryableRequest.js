export function createRetryableRequest(load) {
  let request = null;
  return {
    read() {
      if (!request) {
        let current;
        try { current = Promise.resolve(load()); } catch (error) { current = Promise.reject(error); }
        request = current;
        current.catch(() => { if (request === current) request = null; });
      }
      return request;
    },
    reset() { request = null; },
  };
}
