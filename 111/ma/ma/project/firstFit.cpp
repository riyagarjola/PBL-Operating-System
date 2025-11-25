#include <vector>

struct Partition {
    int max_empty_size;
};

int firstFit(const std::vector<Partition>& partitions, int process_size) {
    for (int i = 0; i < partitions.size(); ++i) {
        if (partitions[i].max_empty_size >= process_size)
            return static_cast<int>(i);
    }
    return -1;  
}
