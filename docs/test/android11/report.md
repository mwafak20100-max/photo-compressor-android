# Android 11 run - Photo Compressor

APK: 104036 bytes, SHA-256 980be405e8fc56f3b21819e20a553e097245c0e1d349f7ba0309056072f109cf

| check | result | value |
|---|---|---|
| install | PASS | Performing Streamed Install
Success |
| package_present | PASS | package:com.mwafak.compressor |
| photo_picked | PASS | PICKED bytes=368114 |
| compressed | PASS | ITEM bytes=197946 before=368114 w=1600 h=1200 |
| saved_through_bridge | PASS | ['SAVED name=smoke-source-مضغوط.jpg bytes=197946'] |
| file_in_downloads | FAIL | 0 |
| smaller_than_source | FAIL | 368114 -> 0 |
| under_200kb | FAIL | 0 |
| ad_frame_present | PASS | 1 |
| ad_pixels_rendered | PASS | {'box': [838, 135], 'distinct_colors': 90, 'largest_color_share': 0.869, 'looks_filled': True} |
| still_running | PASS | 3589 |

## App log
```
NET_OK
TEST_IMAGE_SYNTHESIZED
PICKED bytes=368114
SMOKE_CLICK_COMPRESS
ITEM bytes=197946 before=368114 w=1600 h=1200
ALL_DONE count=1
SMOKE_CLICK_SAVE
SAVED name=smoke-source-مضغوط.jpg bytes=197946
AD frames=1 height=50 rect=92,600,320,50 vw=412 vh=660
```
