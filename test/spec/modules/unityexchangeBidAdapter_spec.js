import { expect } from 'chai';
import { spec, ENDPOINT_URL } from '../../../modules/unityexchangeBidAdapter.js';

describe('unityexchangeBidAdapter', function () {
  const bid = {
    bidder: 'unityexchange',
    bidId: 'bid-1',
    adUnitCode: 'banner1',
    params: { placementId: 'test-placement' },
    mediaTypes: { banner: { sizes: [[300, 250]] } }
  };
  const bidderRequest = {
    bidderCode: 'unityexchange',
    bidderRequestId: 'req-1',
    auctionId: 'auction-1',
    bids: [bid],
    gdprConsent: { gdprApplies: true, consentString: 'CONSENT' },
    ortb2: {
      site: { page: 'https://publisher.example' },
      regs: { ext: { gdpr: 1 } },
      user: { ext: { consent: 'CONSENT' } }
    }
  };

  describe('isBidRequestValid', function () {
    it('accepts a banner bid with a placementId', function () {
      expect(spec.isBidRequestValid(bid)).to.equal(true);
    });

    it('rejects a missing or empty placementId', function () {
      expect(spec.isBidRequestValid({ ...bid, params: {} })).to.equal(false);
      expect(spec.isBidRequestValid({ ...bid, params: { placementId: '' } })).to.equal(false);
      expect(spec.isBidRequestValid({ ...bid, params: { placementId: 123 } })).to.equal(false);
    });

    it('rejects a bid without a banner mediaType', function () {
      expect(spec.isBidRequestValid({ ...bid, mediaTypes: { video: {} } })).to.equal(false);
    });
  });

  describe('buildRequests', function () {
    const request = spec.buildRequests([bid], bidderRequest);

    it('POSTs to the exchange endpoint', function () {
      expect(request.method).to.equal('POST');
      expect(request.url).to.equal(ENDPOINT_URL);
    });

    it('builds an ORTB imp with tagid and banner format', function () {
      const imp = request.data.imp[0];
      expect(imp.id).to.equal('bid-1');
      expect(imp.tagid).to.equal('test-placement');
      expect(imp.banner.format).to.deep.equal([{ w: 300, h: 250 }]);
    });

    it('passes GDPR consent through from ortb2', function () {
      expect(request.data.regs.ext.gdpr).to.equal(1);
      expect(request.data.user.ext.consent).to.equal('CONSENT');
    });

    describe('web signals', function () {
      let sandbox;

      function stubConnection(connection) {
        Object.defineProperty(window.navigator, 'connection', { value: connection, configurable: true });
      }

      beforeEach(function () {
        sandbox = sinon.createSandbox();
      });

      afterEach(function () {
        sandbox.restore();
        delete window.navigator.connection;
      });

      it('sends network and preference signals and the connection type', function () {
        stubConnection({ type: 'wifi', effectiveType: '4g', downlink: 10, rtt: 50, saveData: false });
        sandbox.stub(window, 'matchMedia').callsFake((query) => ({
          matches: query === '(prefers-color-scheme: dark)' || query === '(prefers-reduced-motion: reduce)'
        }));

        const device = spec.buildRequests([bid], bidderRequest).data.device;
        expect(device.connectiontype).to.equal(2);
        expect(device.ext.web).to.deep.equal({
          network_downlink: 10,
          network_effective_type: '4g',
          network_rtt: 50,
          network_save_data: false,
          prefers_color_scheme: 'dark',
          prefers_reduced_motion: true
        });
      });

      it('leaves out signals the browser does not expose', function () {
        stubConnection(undefined);
        sandbox.stub(window, 'matchMedia').returns({ matches: false });

        const device = spec.buildRequests([bid], bidderRequest).data.device;
        expect(device?.connectiontype).to.equal(undefined);
        expect(device?.ext?.web).to.deep.equal({ prefers_reduced_motion: false });
      });
    });

    it('sends a live request unless a bid asks for test mode', function () {
      expect(request.data.test).to.equal(0);
      const testBid = { ...bid, params: { ...bid.params, test: true } };
      expect(spec.buildRequests([testBid], bidderRequest).data.test).to.equal(1);
    });
  });

  describe('interpretResponse', function () {
    const request = spec.buildRequests([bid], bidderRequest);

    it('turns an ORTB seatbid into a Prebid bid', function () {
      const body = {
        id: request.data.id,
        cur: 'USD',
        seatbid: [{
          bid: [{ id: 'b1', impid: 'bid-1', price: 1.5, w: 300, h: 250, adm: '<div>ad</div>', crid: 'creative-1' }]
        }]
      };
      const [result] = spec.interpretResponse({ body }, request);
      expect(result).to.include({
        requestId: 'bid-1',
        cpm: 1.5,
        width: 300,
        height: 250,
        ad: '<div>ad</div>',
        creativeId: 'creative-1',
        currency: 'USD',
        netRevenue: true,
        ttl: 300,
        mediaType: 'banner'
      });
    });

    it('returns no bids for an empty (204) response', function () {
      expect(spec.interpretResponse({ body: undefined }, request)).to.deep.equal([]);
    });
  });
});
