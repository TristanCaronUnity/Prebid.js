import { registerBidder } from '../src/adapters/bidderFactory.js';
import { BANNER } from '../src/mediaTypes.js';
import { ortbConverter } from '../libraries/ortbConverter/converter.js';
import { getConnectionInfo, getConnectionType } from '../libraries/connectionInfo/connectionUtils.js';
import { deepSetValue } from '../src/utils.js';

const BIDDER_CODE = 'unityexchange';

const mediaMatches = (query) => window.matchMedia?.(query).matches;

function webSignals() {
  const connection = getConnectionInfo();
  const signals = {
    network_downlink: connection?.downlink,
    network_effective_type: connection?.effectiveType,
    network_rtt: connection?.rtt,
    network_save_data: connection?.saveData,
    prefers_color_scheme: mediaMatches('(prefers-color-scheme: dark)') ? 'dark' : mediaMatches('(prefers-color-scheme: light)') ? 'light' : undefined,
    prefers_reduced_motion: mediaMatches('(prefers-reduced-motion: reduce)')
  };
  return Object.fromEntries(Object.entries(signals).filter(([, value]) => value != null));
}
export const ENDPOINT_URL = 'https://gateway.unityads.unity3d.com/supply/prebid/v1/requests';

const converter = ortbConverter({
  context: {
    netRevenue: true,
    ttl: 300,
    currency: 'USD',
    mediaType: BANNER
  },
  imp(buildImp, bidRequest, context) {
    const imp = buildImp(bidRequest, context);
    imp.tagid = bidRequest.params.placementId;
    return imp;
  },
  request(buildRequest, imps, bidderRequest, context) {
    const request = buildRequest(imps, bidderRequest, context);
    if (context.bidRequests.some((bid) => bid.params.test === true)) {
      request.test = 1;
    }
    const connectionType = getConnectionType();
    if (connectionType && request.device?.connectiontype == null) {
      deepSetValue(request, 'device.connectiontype', connectionType);
    }
    const web = webSignals();
    if (Object.keys(web).length) {
      deepSetValue(request, 'device.ext.web', web);
    }
    return request;
  }
});

export const spec = {
  code: BIDDER_CODE,
  supportedMediaTypes: [BANNER],

  isBidRequestValid: (bid) =>
    typeof bid.params?.placementId === 'string' && bid.params.placementId.length > 0 && !!bid.mediaTypes?.banner,

  buildRequests: (bidRequests, bidderRequest) => ({
    method: 'POST',
    url: ENDPOINT_URL,
    data: converter.toORTB({ bidRequests, bidderRequest })
  }),

  interpretResponse: (serverResponse, request) =>
    serverResponse?.body ? converter.fromORTB({ response: serverResponse.body, request: request.data }).bids : []
};

registerBidder(spec);
