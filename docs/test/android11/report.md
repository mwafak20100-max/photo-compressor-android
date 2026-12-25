# Android 11 run - Photo Compressor

APK: 104036 bytes, SHA-256 8c0a799f3921c9c0daf064282d185d2f074827378ae07a5725c337e0057d81ae

| check | result | value |
|---|---|---|
| install | PASS | Performing Streamed Install
Success |
| package_present | PASS | package:com.mwafak.compressor |
| photo_picked | PASS | PICKED bytes=360544 |
| compressed | PASS | ITEM bytes=193353 before=360544 w=1600 h=1200 |
| saved_through_bridge | PASS | ['SAVED name=smoke-source-مضغوط.jpg bytes=193353'] |
| file_in_downloads | PASS | smoke-source-مضغوط.jpg |
| smaller_than_source | PASS | 360544 -> 193353 |
| under_200kb | PASS | 193353 |
| ad_frame_present | FAIL | 0 |
| ad_pixels_rendered | PASS | {'box': [838, 135], 'distinct_colors': 91, 'largest_color_share': 0.869, 'looks_filled': True} |
| still_running | PASS | 3418 |

## App log
```
NET_OK
TEST_IMAGE_SYNTHESIZED
PICKED bytes=360544
SMOKE_CLICK_COMPRESS
ITEM bytes=193353 before=360544 w=1600 h=1200
ALL_DONE count=1
SMOKE_CLICK_SAVE
SAVED name=smoke-source-مضغوط.jpg bytes=193353
AD frames=0 height=0 rect=92,600,320,50 vw=412 vh=660
```
