// ==============================
// Supabase 云端数据库连接配置
// ==============================

let isAdmin = false;

const SUPABASE_URL =
    "https://xlmtborcaexvezsdtusb.supabase.co";

const SUPABASE_KEY =
    "sb_publishable_avNqwRzMwj-7cbBqvsbJqA_nvuFMWRh";


    // 初始化 Supabase 客户端

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

// 测试云端数据库连接

async function testSupabaseConnection() {

    try {

        const { data, error } = await supabaseClient
            .from("songs")
            .select("id, name, artist, style")
            .limit(5);

        if (error) {
            throw error;
        }

        console.log("Supabase 云端数据库连接成功 ♡");

        console.log("云端歌曲数据：", data);

    } catch (error) {

        console.error(
            "Supabase 连接失败：",
            error.message
        );
    }
}

// 执行连接测试

testSupabaseConnection();

// ==============================
// 游客与管理员界面切换
// ==============================

// 更新页面权限显示

function updateAdminInterface() {

    document.body.classList.toggle(
        "admin-mode",
        isAdmin
    );

    const button =
        document.getElementById("homeAdminButton");

    button.textContent = isAdmin
    ? "⚙"
    : "登录";

    button.title = isAdmin
        ? "个人设置"
        : "管理员登录";

    // 退出登录后返回歌单

    if (!isAdmin) {

        showPage("home");
    }
}

// 首页右上角按钮

document.getElementById("homeAdminButton")
    .onclick = () => {

        if (isAdmin) {

            navButtons[4].click();

        } else {

            document.getElementById("adminLoginButton")
                .click();
        }
    };

// 监听账号身份变化

const accountStatusObserver = new MutationObserver(() => {

    updateAdminInterface();
});

accountStatusObserver.observe(
    document.getElementById("accountStatus"),
    {
        childList: true,
        characterData: true,
        subtree: true
    }
);

// 初始化页面显示

window.addEventListener("DOMContentLoaded", () => {

    updateAdminInterface();
});

// ==============================
// 读取云端歌曲数据（支持分页）
// ==============================

async function fetchCloudSongs() {

    // 记录本次请求的管理员身份

    const adminAccess = isAdmin;


    // 设置分页读取参数

    const pageSize = 500;

    let offset = 0;

    const allSongs = [];


    // ==============================
    // 分批读取云端全部歌曲
    // ==============================

    while (true) {

        // 检查登录身份是否发生变化

        if (adminAccess !== isAdmin) {

            return [];
        }

        let result;


        if (adminAccess) {

            // 管理员读取完整歌曲数据

            result = await supabaseClient

                .rpc("get_admin_songs")

                .order("id", {
                    ascending: true
                })

                .range(
                    offset,
                    offset + pageSize - 1
                );

        } else {

            // 游客只读取公开歌曲信息

            result = await supabaseClient

                .from("songs")

                .select("id, name, artist, style")

                .order("id", {
                    ascending: true
                })

                .range(
                    offset,
                    offset + pageSize - 1
                );
        }


        // 检查读取错误

        if (result.error) {

            throw result.error;
        }


        // 防止读取过程中登录身份发生变化

        if (adminAccess !== isAdmin) {

            return [];
        }


        // 合并当前批次的歌曲数据

        const batch = result.data || [];

        allSongs.push(...batch);


        // 判断是否已经读取全部歌曲

        if (batch.length < pageSize) {

            break;
        }


        // 继续读取下一批歌曲

        offset += pageSize;
    }


    // ==============================
    // 根据访问身份返回歌曲数据
    // ==============================

    return allSongs.map(song => {

        // 公开歌曲信息

        const publicSong = {

            id: song.id,

            name: song.name,

            artist: song.artist,

            style: song.style
        };


        // 游客仅返回公开字段

        if (!adminAccess) {

            return publicSong;
        }


        // 管理员返回完整歌曲信息

        return {

            ...publicSong,

            favorite: Boolean(song.favorite),

            createdAt: song.created_at,

            lastSung: song.last_sung
        };
    });
}
// ==============================
// 添加歌曲到云端数据库
// ==============================

async function insertCloudSong(song) {

    // 检查管理员权限

    if (!isAdmin) {

        throw new Error("仅管理员可以添加歌曲");
    }

    const { error } = await supabaseClient
        .from("songs")
        .insert({

            id: song.id,

            name: song.name,

            artist: song.artist,

            style: song.style,

            favorite: false,

            created_at: new Date().toISOString(),

            last_sung: null
        });

    if (error) {

        throw error;
    }

    console.log("歌曲已成功保存到云端 ♡");
}

// ==============================
// 读取云端粉丝与点歌记录（支持分页）
// ==============================

async function fetchCloudRequests() {

    // 游客不允许读取私人记录

    if (!isAdmin) {

        return {
            fans: [],
            requests: []
        };
    }


    // ==============================
    // 私人数据分页读取函数
    // ==============================

    async function fetchAllRows(table, orderColumn, ascending) {

        const pageSize = 500;

        let offset = 0;

        const allRows = [];

        while (true) {

            // 检查管理员身份

            if (!isAdmin) {

                return [];
            }


            // 分批读取云端数据

            const { data, error } =
                await supabaseClient

                    .from(table)

                    .select("*")

                    .order(orderColumn, {
                        ascending: ascending
                    })

                    .order("id", {
                        ascending: true
                    })

                    .range(
                        offset,
                        offset + pageSize - 1
                    );


            // 检查读取错误

            if (error) {

                throw error;
            }


            // 防止退出登录后返回私人数据

            if (!isAdmin) {

                return [];
            }


            // 合并当前批次的数据

            const batch = data || [];

            allRows.push(...batch);


            // 判断是否已经读取完成

            if (batch.length < pageSize) {

                break;
            }


            // 继续读取下一批

            offset += pageSize;
        }

        return allRows;
    }


    // ==============================
    // 同时分页读取粉丝和点歌数据
    // ==============================

    const [fanRows, requestRows] =
        await Promise.all([

            fetchAllRows(
                "fans",
                "created_at",
                true
            ),

            fetchAllRows(
                "requests",
                "date",
                false
            )
        ]);


    // 保留原有数据格式兼容性

    const fanResult = {

        data: fanRows,

        error: null
    };

    const requestResult = {

        data: requestRows,

        error: null
    };


    // 防止退出登录后返回私人数据

    if (!isAdmin) {

        return {
            fans: [],
            requests: []
        };
    }

    // 转换粉丝数据格式

    const cloudFans = (fanResult.data || [])
        .map(fan => ({

            id: fan.id,

            name: fan.name,

            createdAt: fan.created_at
        }));

    // 转换点歌数据格式

    const cloudRequests = (requestResult.data || [])
        .map(record => ({

            id: record.id,

            songId: record.song_id,

            songName: record.song_name,

            artist: record.artist,

            style: record.style,

            fanId: record.fan_id,

            date: record.date,

            status: record.status,

            sungDate: record.sung_date,

            createdAt: record.created_at
        }));

    return {

        fans: cloudFans,

        requests: cloudRequests
    };
}

/// ==============================
// 读取云端待学歌曲（支持分页）
// ==============================

async function fetchCloudLearningSongs() {

    // 仅管理员可以读取待学歌曲

    if (!isAdmin) {

        return [];
    }


    const pageSize = 500;

    let offset = 0;

    const allSongs = [];


    // ==============================
    // 分批读取全部待学歌曲
    // ==============================

    while (true) {

        // 检查管理员身份

        if (!isAdmin) {

            return [];
        }


        const { data, error } =
            await supabaseClient

                .from("learning_songs")

                .select("*")

                .order("date", {
                    ascending: false
                })

                .order("id", {
                    ascending: true
                })

                .range(
                    offset,
                    offset + pageSize - 1
                );


        // 检查读取错误

        if (error) {

            throw error;
        }


        // 防止退出登录后返回私人数据

        if (!isAdmin) {

            return [];
        }


        // 合并当前批次的数据

        const batch = data || [];

        allSongs.push(...batch);


        // 判断是否已经读取完成

        if (batch.length < pageSize) {

            break;
        }


        // 继续读取下一批

        offset += pageSize;
    }


    // ==============================
    // 转换为网页原有的数据格式
    // ==============================

    return allSongs.map(song => ({

        id: song.id,

        name: song.name,

        artist: song.artist,

        source: song.source,

        fanId: song.fan_id,

        date: song.date,

        status: song.status,

        completedDate: song.completed_date,

        note: song.note || "",

        createdAt: song.created_at
    }));
}


// ==============================
// 读取云端独立演唱记录（支持分页）
// ==============================

async function fetchCloudSingingRecords() {

    // 仅管理员可以读取演唱记录

    if (!isAdmin) {

        return [];
    }


    const pageSize = 500;

    let offset = 0;

    const allRecords = [];


    // ==============================
    // 分批读取全部演唱记录
    // ==============================

    while (true) {

        // 检查管理员身份

        if (!isAdmin) {

            return [];
        }


        const { data, error } =
            await supabaseClient

                .from("singing_records")

                .select("*")

                .order("date", {
                    ascending: false
                })

                .order("id", {
                    ascending: true
                })

                .range(
                    offset,
                    offset + pageSize - 1
                );


        // 检查读取错误

        if (error) {

            throw error;
        }


        // 防止退出登录后返回私人数据

        if (!isAdmin) {

            return [];
        }


        // 合并当前批次的记录

        const batch = data || [];

        allRecords.push(...batch);


        // 判断是否已经读取完成

        if (batch.length < pageSize) {

            break;
        }


        // 继续读取下一批

        offset += pageSize;
    }


    // ==============================
    // 转换为网页原有的数据格式
    // ==============================

    return allRecords.map(record => ({

        id: record.id,

        songId: record.song_id,

        songName: record.song_name,

        artist: record.artist,

        date: record.date,

        createdAt: record.created_at
    }));
}


// ==============================
// 读取云端网站公开配置
// ==============================

async function fetchCloudMusicSettings() {

    const { data, error } =
        await supabaseClient

            .from("music_settings")

            .select(`
                id,
                profile_name,
                music_title,
                profile_bio,
                avatar,
                theme,
                updated_at
            `)

            .eq("id", 1)

            .single();


    // 检查读取错误

    if (error) {

        throw error;
    }


    // 转换为网页使用的数据格式

    return {

        profileName:
            data.profile_name ?? "SL.蔚娅Octavia",

        musicTitle:
            data.music_title || "SL.蔚娅Octavia的音乐手记",

        profileBio:
            data.profile_bio ??
            "记录每一首歌与每一份陪伴",

        avatar:
            data.avatar || null,

        theme:
            data.theme || "bluepink",

        updatedAt:
            data.updated_at
    };
}