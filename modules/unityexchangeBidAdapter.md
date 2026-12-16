# Overview

```
Module Name:  Unity Exchange Bid Adapter
Module Type:  Bidder Adapter
Maintainer:   tristan.caron@unity3d.com
```

# Description

Connects to the Unity exchange for banner bids over OpenRTB 2.x.

# Test Parameters (Banner)
```
var adUnits = [{
    code: 'banner1',
    mediaTypes: {
        banner: {
            sizes: [[300, 250], [728, 90]]
        }
    },
    bids: [{
        bidder: 'unityexchange',
        params: {
            placementId: 'test-placement',
            test: true
        }
    }]
}];
```

# Bid params
| Name          | Scope    | Description                        | Example          |
|:--------------|:---------|:-----------------------------------|:-----------------|
| `placementId` | required | Placement ID assigned by Unity     | `'test-placement'` |
| `test`        | optional | Sends OpenRTB `test: 1`; Unity answers with a non-billable $0.01 test banner | `true` |
