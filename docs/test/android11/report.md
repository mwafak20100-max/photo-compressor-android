# Android 11 run - Photo Compressor

APK: 104036 bytes, SHA-256 980be405e8fc56f3b21819e20a553e097245c0e1d349f7ba0309056072f109cf

| check | result | value |
|---|---|---|
| install | PASS | Performing Streamed Install
Success |
| package_present | PASS | package:com.mwafak.compressor |
| photo_picked | PASS | PICKED bytes=364364 |
| compressed | PASS | ITEM bytes=195524 before=364364 w=1600 h=1200 |
| saved_through_bridge | PASS | ['SAVED name=smoke-source-مضغوط.jpg bytes=195524'] |
| file_in_downloads | PASS | smoke-source-مضغوط.jpg |
| smaller_than_source | PASS | 364364 -> 195524 |
| under_200kb | PASS | 195524 |
| ad_frame_present | FAIL | 0 |
| ad_pixels_rendered | PASS | {'box': [838, 135], 'distinct_colors': 90, 'largest_color_share': 0.869, 'looks_filled': True} |
| still_running | PASS | 3436 |

## App log
```
TEST_IMAGE_SYNTHESIZED
NET_OK
PICKED bytes=364364
SMOKE_CLICK_COMPRESS
ITEM bytes=195524 before=364364 w=1600 h=1200
ALL_DONE count=1
SMOKE_CLICK_SAVE
SAVED name=smoke-source-مضغوط.jpg bytes=195524
AD frames=0 height=0 rect=92,600,320,50 vw=412 vh=660
```
