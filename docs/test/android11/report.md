# Android 11 run - Photo Compressor

APK: 104036 bytes, SHA-256 0bdcd1a9a0e69b3c5d71d8bc7d7b0a2283cd2c68bdd7f6577cf52075424766a6

| check | result | value |
|---|---|---|
| install | PASS | Performing Streamed Install
Success |
| package_present | PASS | package:com.mwafak.compressor |
| photo_picked | PASS | PICKED bytes=364109 |
| compressed | PASS | ITEM bytes=195358 before=364109 w=1600 h=1200 |
| saved_through_bridge | FAIL | [] |
| file_in_downloads | FAIL | 0 |
| smaller_than_source | FAIL | 364109 -> 0 |
| under_200kb | FAIL | 0 |
| ad_frame_present | FAIL | 0 |
| ad_pixels_rendered | PASS | {'box': [838, 135], 'distinct_colors': 90, 'largest_color_share': 0.869, 'looks_filled': True} |
| still_running | PASS | 3110 |

## App log
```
NET_OK
AD_TAG_ERROR
TEST_IMAGE_SYNTHESIZED
PICKED bytes=364109
SMOKE_CLICK_COMPRESS
ITEM bytes=195358 before=364109 w=1600 h=1200
ALL_DONE count=1
AD frames=0 height=0 rect=92,600,320,50 vw=412 vh=660
```
