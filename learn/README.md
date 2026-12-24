# Học qua phim

Trang học cụm từ theo phim: `https://lebaochau231hanu-cmyk.github.io/movie-corpus/learn/`. Dùng chung transcript trong `../subs`.

- `lessons/*.txt`: nội dung soạn tay, mỗi file là một nửa tập phim.
- `tools/build.py`: kiểm tra nội dung, tìm các câu có cụm đã dạy trong mọi transcript (mục "Gặp lại") và tạo `data/*.json`.
- `index.html`, `app.js`, `style.css`: trang web. Tiến độ chỉ lưu trong trình duyệt của người học.

Sau khi thêm transcript hoặc sửa bài: `pip install openpyxl`, rồi chạy `python3 learn/tools/build.py` ở thư mục gốc và commit cả `data/`.

## Định dạng bài

Các phần cách nhau bằng ` | `. Cụm cần học đặt trong `{ }`; nhiều đáp án thì viết `{đáp án chính|đáp án khác}`.

| Dòng | Nội dung |
| --- | --- |
| `@show`, `@season`, `@episode`, `@title`, `@file`, `@part`, `@from`, `@to` | Thông tin phần phim; `@file` là tên file transcript, bỏ "Language Reactor - " và ".xlsx" |
| `== tên buổi \| từ \| tới` | Bắt đầu một buổi |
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
