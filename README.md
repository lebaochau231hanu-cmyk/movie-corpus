# Movie Corpus

Trang web tra từ trong phụ đề Language Reactor (.xlsx). Gõ một từ hoặc cụm từ, trang sẽ hiện tập nào, phút/giây nào, câu tiếng Anh và bản dịch tiếng Việt.

## Thêm tập mới
1. Vào thư mục `subs` trên GitHub, bấm **Add file → Upload files**.
2. Kéo các file `Language Reactor - <tên tập>.xlsx` vào, bấm **Commit changes**.
3. Mở lại trang web (đợi khoảng 1 phút). Tập mới sẽ tự có trong kết quả tìm kiếm.

Mỗi file cần sheet `Subtitles` với các cột `Time`, `Subtitle`, `Human Translation`.

## Ghi chú bối cảnh (notes.json)
File `notes.json` chứa tên phim, số tập, tóm tắt tập và ghi chú từng cảnh (từ phút nào tới phút nào). Khi tìm từ, ghi chú của cảnh tương ứng hiện ngay dưới đoạn hội thoại. Tên mục phải trùng tên file (bỏ phần "Language Reactor - " và ".xlsx"). Tập nào chưa có ghi chú thì trang tự đoán tên phim và số tập từ tên file, ví dụ "Những người bạn T5 ..." thành phim "Những người bạn", tập 5.
