import { registerBidder } from '../src/adapters/bidderFactory.js';
import { BANNER } from '../src/mediaTypes.js';
import { ortbConverter } from '../libraries/ortbConverter/converter.js';
import { getConnectionInfo } from '../libraries/connectionInfo/connectionUtils.js';
import { deepSetValue } from '../src/utils.js';

const BIDDER_CODE = 'unityexchange';

const mediaMatches = (query) => window.matchMedia?.(query).matches;

const compact = (obj) => Object.fromEntries(Object.entries(obj).filter(([, value]) => value != null));

function browserBrand() {
  const brands = (navigator.userAgentData?.brands || []).filter(({ brand }) => !/not.?a.?brand/i.test(brand));
  return brands.find(({ brand }) => brand !== 'Chromium') || brands[0];
}

const TOKEN_CONNECTION_TYPES = { wifi: 'CONNECTION_TYPE_WIFI', cellular: 'CONNECTION_TYPE_CELLULAR' };
const ORTB_CONNECTION_TYPES = { ethernet: 1, wifi: 2, cellular: 3 };

// Proto3 JSON of gatewayprotocol.v1.HeaderBiddingToken, the token the Android and iOS SDKs send.
function headerBiddingToken(device) {
  const connection = getConnectionInfo();
  const brand = browserBrand();
  return {
    clientInfo: {
      sdkVersion: 1000,
      sdkVersionName: '1.0.0',
      platform: 'PLATFORM_WEB',
      mediationProvider: 'MEDIATION_PROVIDER_CUSTOM',
      customMediationName: 'prebid',
      mediationVersion: '$prebid.version$'
    },
    staticDeviceInfo: compact({
      screenWidth: device?.w,
      screenHeight: device?.h,
      web: compact({
        browser: brand?.brand,
        browserVersion: brand?.version,
        userAgentDataPlatform: navigator.userAgentData?.platform || undefined,
        userAgentDataMobile: navigator.userAgentData?.mobile
      })
    }),
    dynamicDeviceInfo: compact({
      language: device?.language,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      connectionType: TOKEN_CONNECTION_TYPES[connection?.type],
      web: compact({
        networkDownlink: connection?.downlink,
        networkEffectiveType: connection?.effectiveType,
        networkRtt: connection?.rtt,
        networkSaveData: connection?.saveData,
        prefersColorScheme: mediaMatches('(prefers-color-scheme: dark)') ? 'dark' : mediaMatches('(prefers-color-scheme: light)') ? 'light' : undefined,
        prefersReducedMotion: mediaMatches('(prefers-reduced-motion: reduce)')
      })
    })
  };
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
    const connectionType = ORTB_CONNECTION_TYPES[getConnectionInfo()?.type];
    if (connectionType && request.device?.connectiontype == null) {
      deepSetValue(request, 'device.connectiontype', connectionType);
    }
    deepSetValue(request, 'ext.unity.token', headerBiddingToken(request.device));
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
