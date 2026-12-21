if (process.env.REPORT_OPEN_HANDLES === "true") {
  afterAll(() => {
    const handles = process._getActiveHandles().map((handle) => ({
      type: handle?.constructor?.name,
      address: typeof handle.address === "function" ? handle.address() : undefined,
      details: handle?.fd ?? handle?.pid ?? undefined,
    }));
    const requests = process._getActiveRequests().map((request) => ({ type: request?.constructor?.name }));
    console.error(`OPEN_HANDLES_REPORT ${JSON.stringify({ handles, requests })}`);
  });
}
