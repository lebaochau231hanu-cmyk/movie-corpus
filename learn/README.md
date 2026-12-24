# Học qua phim

Trang học cụm từ theo phim: `https://lebaochau231hanu-cmyk.github.io/movie-corpus/learn/`. Dùng chung transcript trong `../subs`.

- `lessons/*.txt`: nội dung soạn tay, mỗi file là một nửa tập phim.
- `tools/build.py`: kiểm tra nội dung, tìm các câu có cụm đã dạy trong mọi transcript (mục "Gặp lại") và tạo `data/*.json`.
- `shows.json`: hộp phim, bối cảnh tiếng Việt của từng tập, nội dung từng Part và danh sách tập "Coming soon".
- `index.html`, `app.js`, `style.css`, `sound.js` (tiếng khi bấm): trang web. Đường đi: phim → Ep → Part → Day → nhóm cụm. Khi sửa file js hoặc css, tăng số `?v=` ở cả ba chỗ trong `index.html`. Tiến độ chỉ lưu trong trình duyệt của người học.

Sau khi thêm transcript hoặc sửa bài: `pip install openpyxl`, rồi chạy `python3 learn/tools/build.py` ở thư mục gốc và commit cả `data/`.

## Định dạng bài

Các phần cách nhau bằng ` | `. Cụm cần học đặt trong `{ }`; nhiều đáp án thì viết `{đáp án chính|đáp án khác}`.

| Dòng | Nội dung |
| --- | --- |
| `@show`, `@season`, `@episode`, `@title`, `@file`, `@part`, `@from`, `@to`, `@days` | Thông tin phần phim; `@file` là tên file transcript, bỏ "Language Reactor - " và ".xlsx"; `@days 3 2` là Day 1 có 3 nhóm, Day 2 có 2 nhóm |
| `== tên nhóm \| từ \| tới` | Bắt đầu một nhóm khoảng 10 cụm |
| `# id \| cụm \| nghĩa \| mức \| phút` | Bắt đầu một cụm (`id` không trùng ở mọi bài) |
| `L câu trong phim \| dịch`, `S cảnh`, `U cách dùng`, `T dễ nhầm` | Thẻ từ |
| `X bối cảnh \| câu \| dịch` | Đúng 4 dòng cho mỗi cụm |
| `G câu \| dịch` | Câu cho bài "Đổi bối cảnh" |
| `R câu tiếng Việt \| đáp án / đáp án` | Câu cho bài "Dịch ngược" |
| `P regex` | Mẫu để tìm cụm trong transcript |
| `C câu có ___ \| đúng* ; sai ; sai \| giải thích` | Bài "Chọn cụm hợp cảnh" |
| `D tình huống \| câu mẫu`, `W đề viết \| bài mẫu` | Bài nói và viết |

Dòng `T` (dễ nhầm) viết thành câu trọn vẹn cho người học A1–A2: nêu rõ câu nào, nghe ra sao, chỉ dùng khi nào, còn tình huống khác thì nói câu gì.

Cụm đã dạy ở bài trước thì không soạn lại: mục "Gặp lại" tự nhắc.
